/*
 * TIC site helpers — filters, client search, display clock. No
 * dependencies; every URL used here is read from the page, so the site
 * works from a project subpath and from a custom-domain root alike.
 * Filters: [data-filter-group="kind"] containing [data-filter-value] chips;
 *   [data-filter-item] cards whose value is data-kind / data-category /
 *   data-filter-values / the data-filter-item value itself. "all" shows all.
 *   Optional [data-filter-empty], [data-filter-count]. ?kind= / ?category=
 *   in the URL set the starting chip.
 * Search: form[data-search-form][data-search-index="search-index.json"]
 *   with input[name=q], plus [data-search-results]. Index = an array (or
 *   {pages|items|entries:[...]}) of {title,url,description,text}; URLs in
 *   the index should be relative to the search page (or set
 *   data-search-base on the form to prefix plain relative URLs).
 * Display: [data-display-clock], [data-display-date], [data-fullscreen],
 *   [data-rotate] / [data-orientation="portrait|landscape"] (sets
 *   data-display-orientation on <html>; CSS owns the layout),
 *   [data-current-year].
 * Carousel: [data-carousel] containing .announcement-slide slides,
 *   [data-carousel-prev], [data-carousel-next], [data-carousel-counter]
 *   (written "1 / 3"). Manual only, NO autoplay; one slide = static, the
 *   controls and counter are hidden. Slides are real markup: without this
 *   file they simply stack.
 * Reveal: [data-reveal]. CSS must NOT hide [data-reveal] by itself — this
 *   file adds .will-reveal (opacity 0, 8px down) only to elements below the
 *   fold, then .is-visible once, in view. No JS, failed JS, reduced motion
 *   or no IntersectionObserver = content simply there.
 * The scrolled header (.navbar.is-scrolled) belongs to tic-nav.js.
 */
(function () {
  'use strict';
  var TZ = 'America/Toronto';
  function $$ (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function norm(v) { return String(v || '').trim().toLowerCase(); }
  function itemValues(item, key) {
    var raw = (key && item.getAttribute('data-' + key)) ||
      item.getAttribute('data-filter-values') || item.getAttribute('data-kind') ||
      item.getAttribute('data-category') || item.getAttribute('data-filter-item') || '';
    return String(raw).split(/[\s,]+/).map(norm).filter(Boolean);
  }
  function filters() {
    var params = new URLSearchParams(window.location.search);
    var groups = $$('[data-filter-group]').map(function (el) {
      var key = norm(el.getAttribute('data-filter-group'));
      var local = $$('[data-filter-item]', el);
      return { el: el, key: key, items: local.length ? local : $$('[data-filter-item]'),
        chips: $$('[data-filter-value]', el),
        value: norm(params.get(key) || params.get('kind') || params.get('category') || 'all') || 'all' };
    });
    if (!groups.length) return;
    function apply(push) {
      var seen = [];
      groups.forEach(function (g) {
        g.chips.forEach(function (c) {
          var on = norm(c.getAttribute('data-filter-value')) === g.value;
          c.classList.toggle('is-active', on);
          if (c.tagName === 'BUTTON') c.setAttribute('aria-pressed', String(on));
          if (on) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current');
        });
        g.items.forEach(function (i) { if (seen.indexOf(i) < 0) seen.push(i); });
      });
      var shown = 0;
      seen.forEach(function (item) {
        var ok = groups.every(function (g) {
          return g.items.indexOf(item) < 0 || g.value === 'all' || g.value === '*' ||
            itemValues(item, g.key).indexOf(g.value) >= 0;
        });
        item.hidden = !ok; if (ok) shown++;
      });
      $$('[data-filter-empty]').forEach(function (e) { e.hidden = shown > 0; });
      $$('[data-filter-count]').forEach(function (e) { e.textContent = String(shown); });
      if (push && window.history && history.replaceState) {
        var q = new URLSearchParams(window.location.search);
        groups.forEach(function (g) {
          if (!g.key) return;
          if (g.value === 'all') q.delete(g.key); else q.set(g.key, g.value);
        });
        history.replaceState(null, '', window.location.pathname +
          (q.toString() ? '?' + q.toString() : '') + window.location.hash);
      }
    }
    groups.forEach(function (g) {
      if (!g.chips.some(function (c) { return norm(c.getAttribute('data-filter-value')) === g.value; })) g.value = 'all';
      g.chips.forEach(function (c) {
        c.addEventListener('click', function (e) {
          e.preventDefault(); g.value = norm(c.getAttribute('data-filter-value')) || 'all'; apply(true);
        });
      });
    });
    apply(false);
  }

  /* Index URLs are site-root relative ("about/", and "./" for Home);
     data-search-base ("../" from /search/) prefixes them. "./" must
     not survive as-is or Home links back to the search page itself.
     Absolute, scheme, fragment and parent-relative URLs pass through. */
  function searchHref(base, href) {
    href = String(href == null ? '' : href);
    if (!base || /^(?:[a-z][a-z0-9+.-]*:|\/|#|\.\.\/)/i.test(href)) return href || '#';
    var root = String(base).replace(/\/?$/, '/');
    return root + href.replace(/^(?:\.\/)+/, '');
  }
  function search() {
    var form = document.querySelector('form[data-search-form]');
    var box = document.querySelector('[data-search-results]');
    if (!form || !box) return;
    var input = form.querySelector('input[name=q]');
    var url = form.getAttribute('data-search-index') || box.getAttribute('data-search-index');
    if (!input || !url) return;
    var index = null, failed = false, loading = null;
    function load() {
      if (index) return Promise.resolve();
      if (loading) return loading;
      /* A failed fetch is not latched: the next keystroke or submit
         tries again, so one network blip cannot kill search. */
      loading = fetch(url, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error(r.status); return r.json();
      }).then(function (j) {
        index = Array.isArray(j) ? j : (j.pages || j.items || j.entries || []);
        failed = false;
      }).catch(function () { failed = true; })
        .then(function () { loading = null; });
      return loading;
    }
    function render(q) {
      box.textContent = '';
      var note = document.createElement('p');
      note.className = 'search-results__note';
      if (failed) { note.textContent = 'Search could not be loaded — please use the menu instead.'; box.appendChild(note); return; }
      if (!q) { note.textContent = 'Type a word to search the site.'; box.appendChild(note); return; }
      var terms = norm(q).split(/\s+/).filter(Boolean);
      var hits = (index || []).map(function (e) {
        var title = String(e.title || ''), desc = String(e.description || e.excerpt || '');
        var hay = norm(title + ' ' + desc + ' ' + (e.text || e.content || '') + ' ' + (e.keywords || ''));
        if (!terms.every(function (t) { return hay.indexOf(t) >= 0; })) return null;
        var score = terms.reduce(function (n, t) { return n + (norm(title).indexOf(t) >= 0 ? 2 : 1); }, 0);
        return { e: e, title: title, desc: desc, score: score };
      }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
      note.textContent = hits.length ? hits.length + (hits.length === 1 ? ' result' : ' results')
        : 'Nothing matched “' + q + '”. Try a shorter word.';
      box.appendChild(note);
      var base = form.getAttribute('data-search-base') || '';
      if (!hits.length) return;
      var list = document.createElement('ul');
      list.className = 'search-results__list';
      hits.forEach(function (h) {
        var li = document.createElement('li'), a = document.createElement('a');
        var href = String(h.e.url || h.e.href || h.e.path || '#');
        a.href = searchHref(base, href);
        a.textContent = h.title || href; li.appendChild(a);
        if (h.desc) { var p = document.createElement('p'); p.textContent = h.desc; li.appendChild(p); }
        list.appendChild(li);
      });
      box.appendChild(list);
    }
    function go(push) {
      var q = input.value.trim();
      if (push && window.history && history.replaceState) {
        history.replaceState(null, '', window.location.pathname +
          (q ? '?q=' + encodeURIComponent(q) : ''));
      }
      load().then(function () { render(q); });
    }
    input.value = new URLSearchParams(window.location.search).get('q') || input.value || '';
    form.addEventListener('submit', function (e) { e.preventDefault(); go(true); });
    var t; input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { go(false); }, 200); });
    go(false);
  }

  function clock() {
    var clocks = $$('[data-display-clock]'), dates = $$('[data-display-date]');
    $$('[data-current-year]').forEach(function (e) {
      e.textContent = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(new Date());
    });
    if (!clocks.length && !dates.length) return;
    function tick() {
      var now = new Date();
      clocks.forEach(function (e) {
        var o = { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true };
        if (e.getAttribute('data-display-clock') === 'seconds') o.second = '2-digit';
        e.textContent = new Intl.DateTimeFormat('en-CA', o).format(now);
      });
      dates.forEach(function (e) {
        e.textContent = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long',
          month: 'short', day: 'numeric', year: 'numeric' }).format(now); // "Thursday, Dec 10, 2026"
      });
    }
    tick(); setInterval(tick, 1000);
  }
  function display() {
    $$('[data-fullscreen]').forEach(function (b) {
      b.addEventListener('click', function () {
        try {
          if (document.fullscreenElement) document.exitFullscreen();
          else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
        } catch (e) { /* browser refused; page still works */ }
      });
    });
    $$('[data-rotate]').forEach(function (b) {
      b.addEventListener('click', function () {
        var h = document.documentElement;
        h.setAttribute('data-display-orientation',
          h.getAttribute('data-display-orientation') === 'portrait' ? 'landscape' : 'portrait');
      });
    });
    $$('[data-orientation]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.documentElement.setAttribute('data-display-orientation', b.getAttribute('data-orientation'));
      });
    });
  }
  function carousels() {
    $$('[data-carousel]').forEach(function (box) {
      var slides = $$('.announcement-slide', box);
      if (!slides.length) return;
      var prev = box.querySelector('[data-carousel-prev]');
      var next = box.querySelector('[data-carousel-next]');
      var counter = box.querySelector('[data-carousel-counter]');
      var i = 0;
      function show(n) {
        i = (n + slides.length) % slides.length;
        slides.forEach(function (s, k) {
          s.hidden = k !== i; s.classList.toggle('is-active', k === i);
        });
        if (counter) counter.textContent = (i + 1) + ' / ' + slides.length;
      }
      if (slides.length < 2) { // one announcement is a card, not a carousel
        [prev, next, counter].forEach(function (e) { if (e) e.hidden = true; });
        show(0); return;
      }
      if (prev) prev.addEventListener('click', function () { show(i - 1); });
      if (next) next.addEventListener('click', function () { show(i + 1); });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
      });
      show(0); // and it stays there: no autoplay, nothing moves unasked
    });
  }
  function reveal() {
    var els = $$('[data-reveal]');
    if (!els.length || !('IntersectionObserver' in window) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      var style = document.createElement('style'); // state only, class is JS-only
      style.textContent = '.will-reveal{opacity:0;transform:translateY(8px)}' +
        '.will-reveal.is-visible{opacity:1;transform:none;' +
        'transition:opacity 200ms cubic-bezier(.2,0,0,1),transform 200ms cubic-bezier(.2,0,0,1)}';
      document.head.appendChild(style);
      var io = new IntersectionObserver(function (hits) {
        hits.forEach(function (h) {
          if (h.isIntersecting) { h.target.classList.add('is-visible'); io.unobserve(h.target); }
        });
      }, { rootMargin: '0px 0px -10% 0px' });
      els.forEach(function (e) {
        /* Already on screen: leave it alone, no flash of hidden content.
           Only below-the-fold elements are ever hidden, and only by this
           line — CSS alone hides nothing, so failed JS costs nothing. */
        if (e.getBoundingClientRect().top < window.innerHeight) return;
        e.classList.add('will-reveal'); io.observe(e);
      });
    } catch (err) {
      els.forEach(function (e) { e.classList.remove('will-reveal'); });
    }
  }
  function stickyBar() {
    var bar = document.querySelector('.sticky-bar');
    if (!bar) return;
    var hero = document.querySelector('.hero-sky,.page-hero');
    var last = window.scrollY, ticking = false;
    /* The bar ships hidden and stays hidden until the hero is scrolled
       past, so it never covers the fold on arrival or adds a third Donate
       to the first screen. Past the hero: out of the way while reading
       down, back on scroll up. */
    function pastHero(y) {
      var end = hero ? hero.offsetTop + hero.offsetHeight - 72 : 420;
      return y >= end;
    }
    if (pastHero(window.scrollY)) bar.classList.remove('is-hidden'); // deep link / restored scroll
    function update() {
      ticking = false;
      var y = window.scrollY, d = y - last;
      if (!pastHero(y)) { bar.classList.add('is-hidden'); last = y; return; }
      if (Math.abs(d) < 6) return;
      bar.classList.toggle('is-hidden', d > 0);
      last = y;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
  }
  function run() {
    [filters, search, clock, display, carousels, reveal, stickyBar].forEach(function (fn) {
      try { fn(); } catch (e) { console.warn('[TIC site]', e); } // one failure, not six
    });
  }
  window.TICSite = { _test: { searchHref: searchHref } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

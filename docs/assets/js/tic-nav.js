/*
 * TIC navigation — desktop mega-menu + mobile menu built at runtime from
 * the desktop nav. No dependencies. Timings from the
 * interaction spec §4: panel open 200ms ease-out / 4px settle, close
 * 150ms ease-exit after a 260ms leave delay, Escape closes; mobile panel
 * 250ms in / 200ms out, links stagger 50ms capped at 400ms. Hover never
 * moves a link; colour only. Reduced motion collapses all of it.
 *
 * MARKUP CONTRACT
 * <nav class="navbar">
 *   <div class="navbar-content"><div class="nav-menu">
 *     <a href="prayer/">Prayer</a>
 *     <div data-nav-group="programs"><a href="programs/">Programs</a>
 *       <div class="nav-panel"><div class="nav-panel-grid">
 *         <a href="…" data-description="Fridays after Isha">…</a> …
 *       </div><div class="nav-panel-footer">…</div></div></div>
 *     <div data-nav-group="events">… same shape …</div>
 *     … Announcements, Volunteer, Order Free Quran, Donate button …
 *   </div>
 *   <button data-nav-toggle aria-expanded="false" aria-label="Menu">…</button>
 *   </div>
 *   <div data-nav-mobile hidden>
 *     <div data-nav-mobile-list data-nav-mobile-for="programs"></div>
 *     <div data-nav-mobile-list data-nav-mobile-for="events"></div>
 *   </div>
 * </nav>
 * Top-level links outside the groups are cloned into [data-nav-mobile]
 * ahead of the group lists. If the list containers are absent, this file
 * creates them. Site CSS owns layout/positioning of .nav-panel and
 * [data-nav-mobile]; this file injects only states, timing and focus.
 *
 * IF MARKUP IS MISSING: no .navbar -> no-op. No groups -> plain links.
 * No toggle/panel -> desktop menu still works. Links always navigate:
 * nothing here prevents a click.
 */
(function () {
  'use strict';
  function run() {
    var nav = document.querySelector('.navbar');
    if (!nav) return;
    var $$ = function (s, r) { return Array.prototype.slice.call((r || nav).querySelectorAll(s)); };
    var OUT = 'cubic-bezier(0.2,0,0,1)', EXIT = 'cubic-bezier(0.3,0,0.8,0.15)';
    var style = document.createElement('style');
    style.textContent =
      '.nav-panel{opacity:0;visibility:hidden;transform:translateY(4px);' +
      'transition:opacity 150ms ' + EXIT + ',transform 150ms ' + EXIT + ',visibility 0s 150ms}' +
      '.navbar.is-nav-focus .nav-panel.is-nav-shown{opacity:1;visibility:visible;transform:none;' +
      'transition:opacity 200ms ' + OUT + ',transform 200ms ' + OUT + '}' +
      '.nav-panel a{text-decoration:none}' +
      '.nav-panel a:focus-visible,.nav-mobile__link:focus-visible{outline:2px solid #5cab3b;outline-offset:3px;border-radius:6px}' +
      '.nav-panel .nav-panel-grid>*{flex:1 1 220px}.nav-panel .nav-panel-feature{flex:1 1 300px}' +
      '.nav-panel .nav-panel-footer{border-top:1px solid rgba(21,24,15,.1)}' +
      '.nav-mobile__link{display:block;padding:9px 24px;text-decoration:none;color:#15180f}' +
      '.nav-mobile__link:hover,.nav-mobile__link:focus{background:#fbf8f1}' +
      '.nav-mobile__title{display:block;font-size:15px;font-weight:600}' +
      '.nav-mobile__desc{display:block;font-size:13px;opacity:.65}' +
      '[data-nav-mobile]{opacity:0;transform:translateY(8px);transition:opacity 200ms ' + EXIT + ',transform 200ms ' + EXIT + '}' +
      '[data-nav-mobile].is-open{opacity:1;transform:none;transition:opacity 250ms cubic-bezier(0.16,1,0.3,1),transform 250ms cubic-bezier(0.16,1,0.3,1)}' +
      '@media (max-width:991px){.nav-panel{display:none!important}}' +
      '@media (min-width:992px){[data-nav-mobile]{display:none!important}}' +
      '@media (prefers-reduced-motion:reduce){.nav-panel,[data-nav-mobile],.nav-mobile__link{transition:none!important;transform:none!important}}';
    document.head.appendChild(style);

    var desktop = matchMedia('(min-width: 992px)'), groups = $$('[data-nav-group]');
    var timer = null, lastTrigger = null;
    function close() {
      clearTimeout(timer); nav.classList.remove('is-nav-focus');
      $$('.is-nav-shown').forEach(function (e) { e.classList.remove('is-nav-shown'); });
      groups.forEach(function (g) {
        var a = g.querySelector('a'); if (a) a.setAttribute('aria-expanded', 'false');
      });
    }
    function later() { clearTimeout(timer); timer = setTimeout(close, 260); }
    function open(group) {
      if (!desktop.matches) return;
      clearTimeout(timer); close(); clearTimeout(timer);
      nav.classList.add('is-nav-focus'); group.classList.add('is-nav-shown');
      var panel = group.querySelector('.nav-panel'), a = group.querySelector('a');
      if (panel) panel.classList.add('is-nav-shown');
      if (a) { a.setAttribute('aria-expanded', 'true'); lastTrigger = a; }
    }
    groups.forEach(function (g) {
      var a = g.querySelector('a');
      if (a) { a.setAttribute('aria-haspopup', 'true'); a.setAttribute('aria-expanded', 'false'); }
      g.addEventListener('mouseenter', function () { open(g); });
      g.addEventListener('mouseleave', later);
      g.addEventListener('focusin', function () { open(g); });
      g.addEventListener('focusout', function (e) { if (!g.contains(e.relatedTarget)) later(); });
    });
    nav.addEventListener('mouseleave', later);
    if (desktop.addEventListener) desktop.addEventListener('change', close);

    /* ---- Mobile menu: copied from the desktop nav, once. ---- */
    var panel = nav.querySelector('[data-nav-mobile]'), toggle = nav.querySelector('[data-nav-toggle]');
    function mobileLink(src) {
      var a = document.createElement('a');
      a.className = 'nav-mobile__link'; a.href = src.getAttribute('href') || '#';
      var t = document.createElement('span');
      t.className = 'nav-mobile__title'; t.textContent = src.textContent.trim();
      a.appendChild(t);
      var desc = src.getAttribute('data-description');
      if (desc) {
        var d = document.createElement('span');
        d.className = 'nav-mobile__desc'; d.textContent = desc; a.appendChild(d);
      }
      return a;
    }
    if (panel && !panel.dataset.built) {
      panel.dataset.built = '1';
      var menu = nav.querySelector('.nav-menu') || nav;
      Array.prototype.forEach.call(menu.children, function (child) {
        if (child.hasAttribute && child.hasAttribute('data-nav-group')) {
          var key = child.getAttribute('data-nav-group');
          var list = panel.querySelector('[data-nav-mobile-for="' + key + '"]');
          if (!list) {
            list = document.createElement('div');
            list.setAttribute('data-nav-mobile-list', '');
            list.setAttribute('data-nav-mobile-for', key);
          }
          panel.appendChild(list); // keep desktop order
          var head = child.querySelector('a');
          if (head) list.appendChild(mobileLink(head));
          $$('.nav-panel a', child).forEach(function (a) { list.appendChild(mobileLink(a)); });
        } else if (child.tagName === 'A') {
          panel.appendChild(mobileLink(child));
        }
      });
    }
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function setMobile(on) {
      if (!panel || !toggle) return;
      toggle.setAttribute('aria-expanded', String(on));
      if (on) {
        panel.hidden = false;
        $$('.nav-mobile__link', panel).forEach(function (a, i) {
          a.style.transition = still ? 'none' :
            'opacity 200ms ' + OUT + ' ' + Math.min(i * 50, 400) + 'ms';
          a.style.opacity = still ? 1 : 0;
        });
        requestAnimationFrame(function () {
          panel.classList.add('is-open');
          $$('.nav-mobile__link', panel).forEach(function (a) { a.style.opacity = 1; });
          var first = panel.querySelector('a'); if (first) first.focus();
        });
      } else {
        panel.classList.remove('is-open');
        setTimeout(function () { if (!panel.classList.contains('is-open')) panel.hidden = true; },
          still ? 0 : 200);
        toggle.focus();
      }
    }
    if (toggle && panel) toggle.addEventListener('click', function () {
      setMobile(!panel.classList.contains('is-open'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (panel && panel.classList.contains('is-open')) setMobile(false);
      else { close(); if (lastTrigger) lastTrigger.focus(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

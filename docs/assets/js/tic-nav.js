/*
 * TIC navigation — state only. Exact top bar: Prayer, Donate, Free
 * Qur'an, Programs and Events in one liquid-glass capsule at logo level,
 * plus More, the one dropdown (About / Announcements / Volunteer first,
 * the rest below). No hamburger, no mega-menus, no links built at
 * runtime: markup is static from the generator, site.css owns design.
 *
 * On phones the capsule scrolls sideways inside its own box, so every
 * named button is present without shrinking the logo or overflowing the
 * page. The current button is scrolled into view on load. The liquid
 * indicator lives INSIDE the capsule, so it scrolls and clips with the
 * buttons it points at.
 *
 * More works by touch and click everywhere, opens on hover only where
 * hover is real, and closes on outside tap, Escape (focus back to the
 * button), link click, focus leaving, or the page scrolling away.
 */
(function () {
  'use strict';
  function run() {
    var nav = document.querySelector('.navbar');
    if (!nav) return;
    var $$ = function (s, r) { return Array.prototype.slice.call((r || nav).querySelectorAll(s)); };
    var still = matchMedia('(prefers-reduced-motion: reduce)');

    /* ---- Header: solid at the top, glass once the page moves. ---- */
    function onScroll() { nav.classList.toggle('is-scrolled', window.scrollY > 24); }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    /* ---- Liquid indicator inside the capsule. Donate is solid lime
       and is not a pill. No active pill (home, More pages) = hidden
       until hover/focus. Reduced motion: CSS kills the transition. ---- */
    var capsule = nav.querySelector('[data-nav-capsule]');
    var liquid = nav.querySelector('[data-nav-liquid]');
    var pills = $$('[data-nav-pill]');
    if (capsule && liquid && pills.length) {
      nav.classList.add('has-liquid');
      var home = function () {
        return pills.filter(function (e) { return e.classList.contains('is-current'); })[0] || null;
      };
      var place = function (el, instant) {
        if (!el) { liquid.classList.remove('is-on'); return; }
        if (instant) liquid.style.transition = 'none';
        liquid.style.width = el.offsetWidth + 'px';
        liquid.style.height = el.offsetHeight + 'px';
        liquid.style.transform = 'translate(' + el.offsetLeft + 'px,' + el.offsetTop + 'px)';
        liquid.classList.add('is-on');
        if (instant) requestAnimationFrame(function () { liquid.style.transition = ''; });
      };
      var reset = function () { place(home(), false); };
      /* A current button scrolled out of sight may as well not be in
         the bar: bring it in, without scrolling the page itself. */
      var reveal = function () {
        var el = capsule.querySelector('.is-current');
        if (!el || capsule.scrollWidth <= capsule.clientWidth) return;
        var left = el.offsetLeft - 8;
        var right = el.offsetLeft + el.offsetWidth + 32; /* clear of the fade */
        if (left < capsule.scrollLeft) capsule.scrollLeft = Math.max(0, left);
        else if (right > capsule.scrollLeft + capsule.clientWidth)
          capsule.scrollLeft = right - capsule.clientWidth;
      };
      pills.forEach(function (e) {
        e.addEventListener('mouseenter', function () { place(e, false); });
        e.addEventListener('focus', function () { place(e, false); });
        e.addEventListener('click', function () { place(e, false); });
      });
      $$('.nav-quick .button,[data-nav-more-button]').forEach(function (e) {
        e.addEventListener('mouseenter', reset); e.addEventListener('focus', reset);
      });
      capsule.addEventListener('mouseleave', reset);
      nav.addEventListener('focusout', function (e) {
        if (!nav.contains(e.relatedTarget)) reset();
      });
      var settle = function () { reveal(); place(home(), true); };
      window.addEventListener('resize', settle);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
      settle();
    }

    /* ---- More, the one dropdown. ---- */
    var more = nav.querySelector('[data-nav-more]');
    var button = nav.querySelector('[data-nav-more-button]');
    var panel = nav.querySelector('[data-nav-more-panel]');
    if (!more || !button || !panel) return;
    var hideTimer = null, leaveTimer = null, open = false, openedAt = 0;
    function setMore(on, refocus) {
      clearTimeout(hideTimer); clearTimeout(leaveTimer);
      open = on;
      button.setAttribute('aria-expanded', String(on));
      if (on) {
        openedAt = window.scrollY;
        panel.hidden = false;
        requestAnimationFrame(function () { panel.classList.add('is-open'); });
      } else {
        panel.classList.remove('is-open');
        hideTimer = setTimeout(function () { if (!open) panel.hidden = true; },
          still.matches ? 0 : 200);
        if (refocus) button.focus();
      }
    }
    button.addEventListener('click', function () { setMore(!open, false); });
    panel.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) setMore(false, false);
    });
    /* Hover only where hover is real, so touch never gets a stuck panel */
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      more.addEventListener('mouseenter', function () { clearTimeout(leaveTimer); setMore(true, false); });
      more.addEventListener('mouseleave', function () {
        leaveTimer = setTimeout(function () { setMore(false, false); }, 240);
      });
    }
    document.addEventListener('pointerdown', function (e) {
      if (open && !more.contains(e.target)) setMore(false, false);
    });
    more.addEventListener('focusout', function (e) {
      if (open && !more.contains(e.relatedTarget)) setMore(false, false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && open) setMore(false, true);
    });
    /* The header is sticky, so the panel may stay; a real scroll away
       from where it opened should not leave it floating over reading. */
    window.addEventListener('scroll', function () {
      if (open && Math.abs(window.scrollY - openedAt) > 240) setMore(false, false);
    }, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

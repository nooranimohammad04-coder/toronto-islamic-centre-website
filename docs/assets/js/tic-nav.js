/*
 * TIC navigation — state only. No dependencies, no design, no
 * links built or cloned at runtime: site.css owns all design and timing,
 * and the mobile sheet is STATIC markup from the generator (so the menu is
 * real HTML, in the right order, even before this file runs).
 *
 * MARKUP CONTRACT
 * <nav class="navbar">
 *   <div class="navbar-content"><div class="nav-menu">
 *     <a href="prayer/">Prayer</a>
 *     <div data-nav-group="programs"><a href="programs/">Programs</a>
 *       <div class="nav-panel">… mega-menu links …</div></div>
 *     <div data-nav-group="events">… same shape …</div>
 *     … Announcements, Volunteer, Free Qur'an, Donate …
 *   </div>
 *   <button data-nav-toggle aria-expanded="false" aria-label="Menu">
 *     <span></span><span></span><span></span></button>
 *   </div>
 *   <div class="nav-mobile" data-nav-mobile hidden>
 *     <div class="nav-mobile__links">… 5–7 large links …</div>
 *     <details class="nav-mobile__programs"><summary>Programs</summary>…</details>
 *     <div class="nav-mobile__actions">Donate / Volunteer</div>
 *   </div>
 * </nav>
 *
 * STATE THIS FILE SETS. site.css owns all design and says of the mega-menu
 * "layout only — tic-nav.js injects open/close states and timing", so the
 * one injected block below is exactly that: panel/sheet visibility and
 * transition timing, no colours, layout or typography.
 *   .navbar.is-scrolled          after 24px of scroll (passive listener)
 *   .navbar.is-nav-focus         a desktop mega-menu is open
 *   [data-nav-group].is-nav-shown + its .nav-panel.is-nav-shown
 *   group link aria-expanded / aria-haspopup
 *   .nav-mobile[hidden] + .nav-mobile.is-open, toggle aria-expanded
 *     (the hamburger-to-X morph is CSS off [aria-expanded="true"])
 * Desktop: hover/focus opens, 260ms leave delay, Escape closes and returns
 * focus. Mobile: toggle opens/closes, Escape closes, any link click closes,
 * growing past the desktop breakpoint closes. Links always navigate:
 * nothing here prevents a click.
 *
 * IF MARKUP IS MISSING: no .navbar -> no-op. No groups -> plain links.
 * No toggle/sheet -> desktop menu and the scrolled header still work.
 */
(function () {
  'use strict';
  function run() {
    var nav = document.querySelector('.navbar');
    if (!nav) return;
    var $$ = function (s, r) { return Array.prototype.slice.call((r || nav).querySelectorAll(s)); };
    var OUT = 'cubic-bezier(.2,0,0,1)', EXIT = 'cubic-bezier(.3,0,.8,.15)';
    var style = document.createElement('style');
    style.textContent =
      '.nav-panel{opacity:0;visibility:hidden;transform:translateY(4px);' +
      'transition:opacity 150ms ' + EXIT + ',transform 150ms ' + EXIT + ',visibility 0s 150ms}' +
      '.navbar.is-nav-focus .nav-panel.is-nav-shown{opacity:1;visibility:visible;transform:none;' +
      'transition:opacity 200ms ' + OUT + ',transform 200ms ' + OUT + '}' +
      '.nav-mobile{opacity:0;transform:translateY(8px);transition:opacity 200ms ' + EXIT +
      ',transform 200ms ' + EXIT + '}' +
      '.nav-mobile.is-open{opacity:1;transform:none;transition:opacity 250ms ' + OUT +
      ',transform 250ms ' + OUT + '}' +
      '@media (prefers-reduced-motion:reduce){.nav-panel,.nav-mobile{transition:none;transform:none}}';
    document.head.appendChild(style);
    var desktop = matchMedia('(min-width: 992px)');
    var still = matchMedia('(prefers-reduced-motion: reduce)');

    /* ---- Header: solid at the top, glass once the page moves. ---- */
    function onScroll() { nav.classList.toggle('is-scrolled', window.scrollY > 24); }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });


    /* ---- Liquid indicator: one glass blob slides between the visible
       top buttons (desktop capsule or phone quick capsule). It lives on
       the navbar, not the capsule, so the desktop mega-menu panels keep
       the navbar as their containing block. Donate is solid lime and is
       not a pill. No active pill (home, about…) = hidden until hover.
       Reduced motion: CSS kills the transition, it simply appears. ---- */
    var liquid = nav.querySelector('[data-nav-liquid]');
    var pills = $$('[data-nav-pill]');
    if (liquid && pills.length) {
      nav.classList.add('has-liquid');
      var shown = function (e) { return e.getClientRects().length > 0; };
      var home = function () {
        return pills.filter(function (e) {
          return e.classList.contains('is-current') && shown(e);
        })[0] || null;
      };
      var place = function (el, instant) {
        if (!el || !shown(el)) { liquid.classList.remove('is-on'); return; }
        var n = nav.getBoundingClientRect(), r = el.getBoundingClientRect();
        if (instant) liquid.style.transition = 'none';
        liquid.style.width = r.width + 'px';
        liquid.style.height = r.height + 'px';
        liquid.style.transform = 'translate(' + (r.left - n.left) + 'px,' +
          (r.top - n.top) + 'px)';
        liquid.classList.add('is-on');
        if (instant) requestAnimationFrame(function () { liquid.style.transition = ''; });
      };
      var reset = function () { place(home(), false); };
      pills.forEach(function (e) {
        e.addEventListener('mouseenter', function () { place(e, false); });
        e.addEventListener('focus', function () { place(e, false); });
        e.addEventListener('click', function () { place(e, false); });
      });
      $$('.nav-menu .button,.nav-quick .button,[data-nav-toggle]').forEach(function (e) {
        e.addEventListener('mouseenter', reset); e.addEventListener('focus', reset);
      });
      nav.addEventListener('mouseleave', reset);
      nav.addEventListener('focusout', function (e) {
        if (!nav.contains(e.relatedTarget)) reset();
      });
      var settle = function () { place(home(), true); };
      window.addEventListener('resize', settle);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
      settle();
    }

    /* ---- Desktop mega-menu: hover and keyboard focus, same state. ---- */
    var groups = $$('[data-nav-group]'), timer = null, lastTrigger = null;
    function closePanels() {
      clearTimeout(timer); nav.classList.remove('is-nav-focus');
      $$('.is-nav-shown').forEach(function (e) { e.classList.remove('is-nav-shown'); });
      groups.forEach(function (g) {
        var a = g.querySelector('a'); if (a) a.setAttribute('aria-expanded', 'false');
      });
    }
    function later() { clearTimeout(timer); timer = setTimeout(closePanels, 260); }
    function openPanel(group) {
      if (!desktop.matches) return;
      closePanels(); // also clears any pending leave timer
      nav.classList.add('is-nav-focus'); group.classList.add('is-nav-shown');
      var panel = group.querySelector('.nav-panel'), a = group.querySelector('a');
      if (panel) panel.classList.add('is-nav-shown');
      if (a) { a.setAttribute('aria-expanded', 'true'); lastTrigger = a; }
    }
    groups.forEach(function (g) {
      var a = g.querySelector('a');
      if (a) { a.setAttribute('aria-haspopup', 'true'); a.setAttribute('aria-expanded', 'false'); }
      g.addEventListener('mouseenter', function () { openPanel(g); });
      g.addEventListener('mouseleave', later);
      g.addEventListener('focusin', function () { openPanel(g); });
      g.addEventListener('focusout', function (e) { if (!g.contains(e.relatedTarget)) later(); });
    });
    nav.addEventListener('mouseleave', later);

    /* ---- Mobile sheet: static markup, this only opens and closes it. ---- */
    var sheet = nav.querySelector('.nav-mobile, [data-nav-mobile]');
    var toggle = nav.querySelector('[data-nav-toggle]');
    var hideTimer = null;
    function isOpen() { return !!sheet && sheet.classList.contains('is-open'); }
    function setMobile(on, refocus) {
      if (!sheet || !toggle) return;
      clearTimeout(hideTimer);
      toggle.setAttribute('aria-expanded', String(on));
      if (on) {
        closePanels();
        sheet.hidden = false;
        /* Next frame, so CSS can transition from the closed state instead
           of the sheet simply appearing already open. */
        requestAnimationFrame(function () {
          sheet.classList.add('is-open');
          var first = sheet.querySelector('a, summary, button');
          if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
        });
      } else {
        sheet.classList.remove('is-open');
        /* Let the CSS close transition finish, then take it out of the
           tab order for real. Reopening inside the window cancels this. */
        hideTimer = setTimeout(function () { if (!isOpen()) sheet.hidden = true; },
          still.matches ? 0 : 200);
        if (refocus) toggle.focus();
      }
    }
    if (toggle && sheet) {
      toggle.addEventListener('click', function () { setMobile(!isOpen(), false); });
      sheet.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('a')) setMobile(false, false);
      });
    }
    if (desktop.addEventListener) desktop.addEventListener('change', function () {
      closePanels();
      if (desktop.matches && sheet) { // never strand an open sheet on desktop
        clearTimeout(hideTimer); sheet.classList.remove('is-open'); sheet.hidden = true;
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (isOpen()) setMobile(false, true);
      else if (nav.classList.contains('is-nav-focus')) {
        closePanels(); if (lastTrigger) lastTrigger.focus();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

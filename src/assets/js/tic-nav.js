/*
 * TIC navigation — state only. Exact top bar: Prayer, Donate, Free
 * Qur'an, Programs & Events as one item in the liquid-glass capsule at logo level,
 * plus More, the one dropdown (About / Announcements / Volunteer first,
 * the rest below). No hamburger, no mega-menus, no links built at
 * runtime: markup is static from the generator, site.css owns design.
 *
 * On phones the bar is two rows (logo + More, then the full capsule),
 * so all four buttons are visible at once: nothing scrolls sideways,
 * nothing is truncated. The liquid indicator lives inside the capsule.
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

    /* ---- Header: glass throughout, deeper shadow once it moves.
       Phones: the two-row bar shrinks past 160px of scroll and
       restores under 80px. Position only, no direction or travel
       state: the old accumulated-travel machine reset on every
       direction change (scroll anchoring, a small scroll up, a
       restored position), so in a real browser it could sit deep
       in the page never having compacted. The 80px gap between
       thresholds is wider than the ~20px the bar shrinks, so the
       height change can never flap or feed back. ---- */
    var settleLiquid = function () {};
    var compact = false, ticking = false;
    var phone = matchMedia('(max-width:767px)');
    function setCompact(on) {
      if (on === compact) return;
      compact = on;
      nav.classList.toggle('is-compact', on);
      /* Capsule height changes with it: re-place the indicator once
         the 260ms transition has landed (at once if motion is reduced). */
      setTimeout(settleLiquid, still.matches ? 0 : 290);
    }
    function onScroll() {
      ticking = false;
      var y = Math.max(0, window.scrollY);
      nav.classList.toggle('is-scrolled', y > 24);
      if (!phone.matches) { setCompact(false); return; }
      if (y > 160) setCompact(true);
      else if (y < 80) setCompact(false);
      /* 80-160: keep whatever state we are in (the hysteresis gap) */
    }
    onScroll();
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    window.addEventListener('resize', onScroll);

    /* ---- Liquid indicator inside the capsule. All four buttons are
       pills, Donate included (one small lime dot, never a solid fill, so
       the filled green indicator can only mean current/hovered). No
       active pill (home, More pages) = hidden until hover/focus.
       Reduced motion: CSS kills the transition. ---- */
    var capsule = nav.querySelector('[data-nav-capsule]');
    var liquid = nav.querySelector('[data-nav-liquid]');
    var pills = $$('[data-nav-pill]');
    if (capsule && liquid && pills.length) {
      nav.classList.add('has-liquid');
      var home = function () {
        return pills.filter(function (e) { return e.classList.contains('is-current'); })[0] || null;
      };
      var place = function (el, instant) {
        pills.forEach(function (e) { e.classList.toggle('is-liquid-target', e === el); });
        if (!el) { liquid.classList.remove('is-on'); return; }
        if (instant) liquid.style.transition = 'none';
        liquid.style.width = el.offsetWidth + 'px';
        liquid.style.height = el.offsetHeight + 'px';
        liquid.style.transform = 'translate(' + el.offsetLeft + 'px,' + el.offsetTop + 'px)';
        liquid.classList.add('is-on');
        if (instant) requestAnimationFrame(function () { liquid.style.transition = ''; });
      };
      var reset = function () { place(home(), false); };
      pills.forEach(function (e) {
        e.addEventListener('mouseenter', function () { place(e, false); });
        e.addEventListener('focus', function () { place(e, false); });
        e.addEventListener('click', function () { place(e, false); });
      });
      $$('[data-nav-more-button]').forEach(function (e) {
        e.addEventListener('mouseenter', reset); e.addEventListener('focus', reset);
      });
      capsule.addEventListener('mouseleave', reset);
      nav.addEventListener('focusout', function (e) {
        if (!nav.contains(e.relatedTarget)) reset();
      });
      var settle = function () { place(home(), true); };
      settleLiquid = settle;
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
        /* Two frames: hidden removal must paint before is-open, or the
           transition can be skipped; guard against a fast re-close. */
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { if (open) panel.classList.add('is-open'); });
        });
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

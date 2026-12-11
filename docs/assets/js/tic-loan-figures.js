/*
 * TIC loan figures — fills every [data-loan] span and the progress bar
 * from the generator-rendered source element. No dependencies.
 *
 * MARKUP CONTRACT
 * One source element per page, its attributes rendered from the site data
 * (numbers live in the data files, never here):
 *   <div data-loan-src="1" data-lent="…" data-repaid="…" data-due="…"
 *        data-due-label="…" data-due-month="…" data-asof="…" hidden></div>
 * Output spans, anywhere on the page, any number of each:
 *   [data-loan="lent|lent-long|repaid|repaid-long|outstanding|
 *    outstanding-long|due|due-long|due-month|due-label|asof|percent"]
 *   Short = $3.9M / $500K style; long = $3.9 million; percent = 48.7%
 *   (one decimal, % included). Put a generator-rendered fallback value in
 *   each span, not a placeholder like "$ 1*" — it is what no-JS sees.
 * Bar: #repaid-progress and/or [data-loan-bar], initial CSS width:0.
 *
 * IF THE DATA IS MISSING/INVALID: spans keep their generator-rendered
 * fallback text, the bar stays at 0, and the problem is logged. Nothing
 * is invented and no stale figure is hardcoded in this file.
 */
(function () {
  'use strict';
  function run() {
    var src = document.querySelector('[data-loan-src]');
    if (!src) return;
    var n = function (k) {
      var v = Number(String(src.getAttribute('data-' + k) || '').replace(/[$,\s]/g, ''));
      return isFinite(v) && v >= 0 ? v : null;
    };
    var lent = n('lent'), repaid = n('repaid'), due = n('due');
    if (!lent || repaid == null || due == null || repaid > lent) {
      console.warn('[TIC loan] missing/invalid loan figures; fallback text kept.');
      return;
    }
    var outstanding = lent - repaid, percent = repaid / lent * 100;
    function trim(v) { return String(Math.round(v * 10) / 10).replace(/\.0$/, ''); }
    function money(v, long) {
      if (v >= 1e6) return '$' + trim(v / 1e6) + (long ? ' million' : 'M');
      if (v >= 1e3) return '$' + trim(v / 1e3) + (long ? ' thousand' : 'K');
      return '$' + v.toLocaleString('en-CA');
    }
    var values = {
      'lent': money(lent), 'lent-long': money(lent, 1),
      'repaid': money(repaid), 'repaid-long': money(repaid, 1),
      'outstanding': money(outstanding), 'outstanding-long': money(outstanding, 1),
      'due': money(due), 'due-long': money(due, 1),
      'due-month': src.getAttribute('data-due-month') || '',
      'due-label': src.getAttribute('data-due-label') || '',
      'asof': src.getAttribute('data-asof') || '',
      'percent': percent.toFixed(1) + '%'
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-loan]'), function (el) {
      var v = values[el.getAttribute('data-loan')];
      if (v) el.textContent = v;
    });
    /* Interaction spec §8: a progress bar accelerates (slow start, fast
       finish), 600ms, once, on scroll into view. Reduced motion: final
       value instantly. */
    var bars = Array.prototype.slice.call(document.querySelectorAll('#repaid-progress,[data-loan-bar]'));
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* ARIA immediately, not when the bar scrolls into view: a screen
       reader can reach it long before IntersectionObserver fires. */
    bars.forEach(function (bar) {
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', percent.toFixed(1));
      if (!bar.getAttribute('aria-label') && !bar.getAttribute('aria-labelledby'))
        bar.setAttribute('aria-label', 'Community loan repaid');
    });
    function fill(bar) {
      bar.style.transition = still ? 'none' : 'width 600ms cubic-bezier(0.3,0,0.8,0.15)';
      bar.style.width = percent.toFixed(1) + '%';
    }
    if (still || !('IntersectionObserver' in window)) { bars.forEach(fill); return; }
    var io = new IntersectionObserver(function (hits) {
      hits.forEach(function (h) { if (h.isIntersecting) { fill(h.target); io.unobserve(h.target); } });
    }, { threshold: 0.25 });
    bars.forEach(function (b) { io.observe(b); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

/*
 * TIC theme refinement — deferred, on EVERY page, after tic-prayer.js and
 * before tic-hero-sky.js. The inline head script (tic-theme-core.js) has
 * already painted the right theme from the Toronto solar calculation;
 * this file sharpens that decision to the real adhan sunrise and Maghrib
 * (Maghrib = sunset) as soon as window.TICPrayer.ready resolves, then
 * re-checks every minute so an open page flips live at sunset/sunrise.
 * Prayer data missing, invalid or stale (not Toronto's today) simply
 * keeps the solar calculation — the site still flips on time offline.
 * A preview override (from ?theme=, or restored from sessionStorage by
 * the inline core) wins and stays: nothing here touches it.
 * Script order matters: this interval and ready-handler register before
 * the hero's, so the hero sky always reads the just-updated data-theme.
 */
(function () {
  'use strict';
  var T = window.TICTheme;
  if (!T) return;
  function prayerSun(ms) { // {sunrise, sunset} epoch seconds, or null
    var s = window.TICPrayer && window.TICPrayer.state;
    if (!s || (s.status !== 'ok' && s.status !== 'adhan-only')) return null;
    if (s.today !== T.torontoDate(ms).key) return null; // stale day: solar wins
    var ad = s.adhan && s.adhan[s.today];
    return ad && ad.sunrise != null && ad.maghrib != null
      ? { sunrise: ad.sunrise, sunset: ad.maghrib } : null;
  }
  function tick() { var ms = Date.now(); T.update(prayerSun(ms), ms); }
  T.refresh = tick;
  if (T._test) T._test.prayerSun = prayerSun;
  if (T.override) return; // preview: already applied inline, never re-decided
  tick();
  var ready = window.TICPrayer && window.TICPrayer.ready;
  if (ready) ready.then(tick, tick);
  setInterval(tick, 60000);
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick(); // background tabs throttle timers
    });
  }
})();

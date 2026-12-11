/* TIC theme decision — the whole site follows Toronto's real sun.
 * scripts/build.mjs inlines this file verbatim in <head>, BEFORE the
 * stylesheet, so the first paint is already the right theme (no flash);
 * tests load this same file. Deferred tic-theme.js then refines the
 * decision from the real adhan sunrise/Maghrib and re-checks each minute.
 * CONTRACT for CSS: <html data-theme="night|dawn|day|dusk">, plus
 * color-scheme (light for day, dark for dawn/dusk/night) set inline here.
 * PHASES (sr = sunrise, ss = sunset/Maghrib):
 *   night  now < sr-45m  or  now >= ss+45m
 *   dawn   sr-45m <= now < sr+60m
 *   day    sr+60m <= now < ss-60m
 *   dusk   ss-60m <= now < ss+45m
 * Preview override: ?theme=night|dawn|day|dusk — harmless, read-only,
 * wins over the sun and the prayer data, and stays for that page view. */
(function () {
  'use strict';
  var THEMES = ['night', 'dawn', 'day', 'dusk'], current = null;
  function parseOverride(search) {
    var m = /(?:^|[?&])theme=([^&#]*)/.exec(String(search || ''));
    if (!m) return null;
    var v = m[1];
    try { v = decodeURIComponent(v); } catch (e) { /* keep raw */ }
    v = v.trim().toLowerCase();
    return THEMES.indexOf(v) >= 0 ? v : null;
  }
  var override = parseOverride(typeof location !== 'undefined' ? location.search : '');
  function phaseAt(now, sr, ss) { // epoch seconds; null on unusable times
    if (!Number.isFinite(now) || !Number.isFinite(sr) || !Number.isFinite(ss) || ss <= sr) return null;
    return now < sr - 2700 || now >= ss + 2700 ? 'night'
      : now < sr + 3600 ? 'dawn' : now < ss - 3600 ? 'day' : 'dusk';
  }
  /* Toronto calendar date (DST-aware) for an instant: {y,m,d,key}. */
  function torontoDate(ms) {
    var p = {}, d = new Date(ms);
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric',
        month: '2-digit', day: '2-digit' }).formatToParts(d)
        .forEach(function (x) { p[x.type] = x.value; });
    } catch (e) { p = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }; }
    function pad(v) { return (+v < 10 ? '0' : '') + +v; }
    return { y: +p.year, m: +p.month, d: +p.day,
      key: p.year + '-' + pad(p.month) + '-' + pad(p.day) };
  }
  /* Sunrise/sunset for the masjid (43.6663, -79.3857) on the Toronto date
   * containing `ms`, as epoch seconds. Standard NOAA/SunCalc solar-position
   * calculation (mean anomaly, equation of centre, declination, hour angle
   * at -0.833 deg for refraction + solar disc) — good to a couple of
   * minutes, and the adhan times supersede it as soon as they arrive.
   * Anchored at 17:00 UTC (midday in Toronto year-round) so the Julian
   * cycle can never round to the neighbouring day near midnight. */
  function solar(ms) {
    var R = Math.PI / 180, lw = 79.3857 * R, phi = 43.6663 * R; // lw = -lng
    var t = torontoDate(ms == null ? Date.now() : ms);
    var d = Date.UTC(t.y, t.m - 1, t.d, 17) / 864e5 - 10957.5; // days since J2000
    var n = Math.round(d - .0009 - lw / (2 * Math.PI));
    var ds = .0009 + lw / (2 * Math.PI) + n; // approximate solar transit
    var M = (357.5291 + .98560028 * ds) * R; // solar mean anomaly
    var L = M + (1.9148 * Math.sin(M) + .02 * Math.sin(2 * M) +
      .0003 * Math.sin(3 * M)) * R + 282.9372 * R; // ecliptic longitude
    var dec = Math.asin(Math.sin(L) * Math.sin(23.4397 * R));
    var transit = function (x) { return 2451545 + x + .0053 * Math.sin(M) - .0069 * Math.sin(2 * L); };
    var noon = transit(ds);
    var H = Math.acos((Math.sin(-.833 * R) - Math.sin(phi) * Math.sin(dec)) /
      (Math.cos(phi) * Math.cos(dec))); // hour angle at sunrise/sunset
    var set = transit(.0009 + (H + lw) / (2 * Math.PI) + n);
    var sec = function (j) { return (j - 2440587.5) * 86400; }; // Julian -> epoch s
    return { sunrise: sec(noon - (set - noon)), sunset: sec(set) };
  }
  function apply(theme) {
    if (THEMES.indexOf(theme) < 0) return current;
    current = theme;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme === 'day' ? 'light' : 'dark';
    }
    return current;
  }
  /* Decide + apply. `sun` is {sunrise, sunset} epoch seconds when real
   * prayer data is in hand; omitted/unusable = the solar calculation. */
  function update(sun, ms) {
    if (override) return apply(override); // preview override wins and stays
    ms = ms == null ? Date.now() : ms;
    var s = sun && phaseAt(ms / 1000, sun.sunrise, sun.sunset) ? sun : solar(ms);
    return apply(phaseAt(ms / 1000, s.sunrise, s.sunset) || 'night');
  }
  window.TICTheme = { override: override, phaseAt: phaseAt, solar: solar,
    parseOverride: parseOverride, torontoDate: torontoDate, apply: apply,
    update: update, current: function () { return current; },
    _test: { phaseAt: phaseAt, solar: solar, parseOverride: parseOverride,
      torontoDate: torontoDate, update: update } };
  update(); // first paint: override, else Toronto sun right now
})();

/*
 * TIC living hero sky. Loaded by the static generator AFTER tic-prayer.js.
 * MARKUP (layers absolute inset 0; discs absolute 0/0, round, 48px mobile /
 * 64px desktop — CSS owns size, this file only moves them):
 * <section class="hero-sky" data-phase="night" data-sky="dark">
 *  <div class="hero-sky__gradient hero-sky__gradient--a"></div>
 *  <div class="hero-sky__gradient hero-sky__gradient--b"></div>
 *  <div class="hero-sky__stars"></div><div class="hero-sky__sun"></div>
 *  <div class="hero-sky__moon"></div>
 *  <div class="hero-sky__content">Basmala, H1, prayer strip, CTAs</div>
 * </section>
 *
 * The hero follows the SITE theme (<html data-theme>, decided by
 * tic-theme-core.js + tic-theme.js — this file never re-decides it, so the
 * sky can never contradict the page): night is dark green/ink with stars,
 * dawn and dusk are dark and warm (deep green-plum into an amber horizon
 * glow), and day is a bright sunny sky (pale blue into a warm cream
 * horizon, sun glow, no stars). data-sky is "light" for day, else "dark";
 * CSS puts ink/deep-green hero text on the day sky and cream on the rest.
 * A ?theme= preview override also parks the matching disc on the arc
 * (sun low at dawn/dusk, high by day, moon by night) so previews are true.
 *
 * A body is ALWAYS visible and always inside the hero: the sun between
 * sunrise and Maghrib, the moon for the rest of the night. Both ride the
 * same clamped arc — x 8%..92% of the hero, y 12%..38% of its height, so
 * the disc sits above/behind the headline's top area and never behind the
 * prayer strip or off-screen. The moon's POSITION is night progress
 * (sunset -> sunrise), not astronomical moonrise, which can put it below
 * the horizon all evening; its PHASE shadow is the real synodic phase, and
 * even a new moon keeps a faint disc and ring.
 * DOWN: iqamah down -> sky still works off the adhan; adhan down/invalid ->
 * the Toronto solar calculation from tic-theme-core.js (same times that
 * decided the site theme), still showing a sun or a moon. Only if that
 * core is somehow absent does it fall back to the crude Toronto clock.
 * Reduced motion: correct static sky, no transitions. Nothing loops; the
 * disc glides once a minute and palettes crossfade on phase change.
 */
(function () {
  'use strict';
  var hero = document.querySelector('.hero-sky');
  if (!hero) return;
  function q(s) { return hero.querySelector('.hero-sky__' + s); }
  var E = ' cubic-bezier(.2,0,0,1)';
  var A = q('gradient--a'), B = q('gradient--b'), stars = q('stars'),
      sun = q('sun'), moon = q('moon'), front = A, phase = null, state = null;
  if (!A || !B || !sun || !moon) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  /* top, mid, base, horizon glow, star opacity. Disc gradients and glow
     are site.css — this file never repaints them flat. */
  var P = {
    dawn:  ['#12241b', '#2d2a33', '#3d2c22', 'rgba(238,176,92,.36)',
            .3],  // deep green-plum, amber horizon; cream text
    day:   ['#a9d6e8', '#d3ecf2', '#f8ecd0', 'rgba(255,211,130,.50)',
            0],   // bright sunny sky, warm cream horizon; ink text (CSS)
    dusk:  ['#0e2016', '#2a2330', '#3a2a20', 'rgba(237,164,94,.38)',
            .55], // dark warm, first stars; cream text
    night: ['#0a1f12', '#0f2a19', '#142f1d', 'rgba(156,201,138,.10)',
            1]    // dark green/ink, full stars; cream text
  };
  var shadow = document.createElement('div');
  shadow.style.cssText = 'position:absolute;inset:0;border-radius:50%;' +
    'background:rgba(13,35,21,.84)'; // .84, not opaque: a new moon still shows
  moon.style.overflow = 'hidden'; moon.appendChild(shadow);
  if (stars && !stars.children.length) { // static, seeded: same sky every visit
    var seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i < 90; i++) {
      var d = document.createElement('span'), r = rnd();
      var s = r < .55 ? 1 : r < .82 ? 1.5 : r < .95 ? 2 : 2.5;
      d.style.cssText = 'position:absolute;border-radius:50%;background:' +
        (rnd() < .22 ? '#f7e8c8' : '#fbf8f1') + ';width:' + s + 'px;height:' + s +
        'px;opacity:' + (.25 + rnd() * .65).toFixed(2) +
        ';left:' + (rnd() * 100).toFixed(1) + '%;top:' + (rnd() * 85).toFixed(1) + '%' +
        (s >= 2 ? ';box-shadow:0 0 6px 1px rgba(251,248,241,.55)' : '');
      stars.appendChild(d);
    }
  }
  function paint(next) {
    if (next === phase) return;
    var p = P[next], back = front === A ? B : A, first = !phase;
    back.style.background = 'radial-gradient(ellipse 75% 50% at 50% 112%,' + p[3] +
      ' 0%,rgba(0,0,0,0) 70%),linear-gradient(180deg,' + p[0] + ' 0%,' + p[1] +
      ' 55%,' + p[2] + ' 100%)';
    [A, B].forEach(function (l) {
      l.style.transition = still.matches || first ? 'none' : 'opacity 2000ms' + E;
    });
    back.style.opacity = 1; front.style.opacity = 0;
    front = back; phase = next;
    hero.dataset.phase = next;
    hero.dataset.sky = next === 'day' ? 'light' : 'dark';
    if (stars) {
      stars.style.transition = still.matches || first ? 'none' : 'opacity 2000ms' + E;
      stars.style.opacity = p[4];
    }
  }
  /* t = 0..1 across the arc, left (east) to right (west), hard-clamped
     inside the hero. null hides the body. The first placement never
     transitions, so a disc cannot fly in from the top-left corner. */
  function place(el, t, instant) {
    if (t == null) { el.style.opacity = 0; return; }
    t = Math.max(0, Math.min(1, t));
    var w = hero.clientWidth, h = hero.clientHeight;
    var x = w * (.08 + .84 * t);
    var y = h * (.30 - .22 * Math.sin(Math.PI * t)); // 30% at the ends, 8% at the top
    /* Clear zone: the disc (plus its glow) never sits behind the Basmala or
       the headline. Measured from the real text, so it holds at every width:
       lift above the text if there is sky, otherwise step to the nearer
       side lane. The arc's progress (t) is still the real prayer progress. */
    var r = (el.offsetWidth || 48) / 2 + 16; // disc + glow
    var hr = hero.getBoundingClientRect();
    var text = [hero.querySelector('.basmala'), hero.querySelector('h1')].filter(Boolean);
    if (text.length) {
      var top = 1e9, bottom = 0, left = 1e9, right = 0;
      text.forEach(function (n) {
        var b = n.getBoundingClientRect();
        top = Math.min(top, b.top - hr.top); bottom = Math.max(bottom, b.bottom - hr.top);
        if (n.tagName === 'H1') { left = b.left - hr.left; right = b.right - hr.left; }
      });
      if (left === 1e9) { left = w * .15; right = w * .85; }
      if (x + r > left && x - r < right && y + r > top && y - r < bottom) {
        if (top - r - 6 >= r - 10) y = top - r - 6;
        else x = t < .5 ? Math.max(r - 6, left - r - 8) : Math.min(w - r + 6, right + r + 8);
      }
    }
    x = Math.max(20, Math.min(w - 20, x));
    y = Math.max(20, Math.min(h - 20, y));
    el.style.transition = still.matches || instant || !el._placed ? 'none'
      : 'transform 2000ms' + E + ',opacity 200ms' + E;
    el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) +
      'px,0) translate(-50%,-50%)';
    el.style.opacity = 1; el._placed = true;
  }
  function moonPhase(now) {
    var age = (((now - 947182440) / 86400) % 29.530588853 + 29.530588853) % 29.530588853;
    var p = age / 29.530588853;
    shadow.style.transform = 'translateX(' +
      (p < .5 ? -200 * p : 200 * (1 - p)).toFixed(1) + '%)';
  }
  function addDays(key, n) {
    var a = key.split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n));
    function pad(v) { return (v < 10 ? '0' : '') + v; }
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* The site theme is the decision; `fallback` only covers a missing core. */
  function siteTheme(fallback) {
    var t = document.documentElement.dataset.theme;
    return P[t] ? t : fallback;
  }
  function tick(instant) {
    var ms = Date.now(), now = ms / 1000, T = window.TICTheme;
    moonPhase(now);
    if (T && T.override) { // ?theme= preview: that sky, its disc on the arc
      hero.dataset.skyState = 'preview';
      paint(T.override);
      var at = { dawn: .08, day: .5, dusk: .92 }[T.override];
      if (at != null) { place(sun, at, instant); place(moon, null); }
      else { place(sun, null); place(moon, .5, instant); }
      return;
    }
    var ad = state && state.adhan && state.adhan[state.today];
    var ok = state && (state.status === 'ok' || state.status === 'adhan-only') &&
             ad && ad.sunrise != null && ad.maghrib != null &&
             (!T || state.today === T.torontoDate(ms).key);
    /* Real adhan times, else the same Toronto solar calculation that
       decided the site theme — never a crude clock while the core lives. */
    var times = ok ? { sunrise: ad.sunrise, sunset: ad.maghrib } // Maghrib = sunset
      : T ? T.solar(ms) : null;
    hero.dataset.skyState = ok ? state.status : times ? 'solar' : 'clock-only';
    if (!times) { // core absent: Toronto clock — a sun or a moon, never bare
      var p = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit',
        minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
        .forEach(function (x) { p[x.type] = x.value; });
      var hr = (+p.hour % 24) + (+p.minute) / 60;
      if (hr >= 6 && hr < 18) {
        paint(siteTheme(hr < 8 ? 'dawn' : hr < 16 ? 'day' : 'dusk'));
        place(sun, (hr - 6) / 12, instant); place(moon, null);
      } else {
        paint(siteTheme('night'));
        place(sun, null); place(moon, ((hr + 24 - 18) % 24) / 12, instant);
      }
      return;
    }
    var sr = times.sunrise, ss = times.sunset;
    paint(siteTheme(T ? T.phaseAt(now, sr, ss) :
      now < sr - 2700 || now >= ss + 2700 ? 'night' :
      now < sr + 3600 ? 'dawn' : now < ss - 3600 ? 'day' : 'dusk'));
    if (now >= sr && now <= ss) {
      place(sun, (now - sr) / (ss - sr), instant); place(moon, null);
    } else {
      /* Night progress, sunset -> sunrise, from the neighbouring day's
         times (adhan month data, or the solar calculation a day over).
         Clamped in place(), so the moon is on the arc from Maghrib to
         sunrise without exception. */
      var next = now >= ss, other = {};
      if (ok) {
        var o = state.adhan[addDays(state.today, next ? 1 : -1)] || {};
        other = { sunrise: o.sunrise, sunset: o.maghrib };
      } else if (T) other = T.solar(ms + (next ? 864e5 : -864e5));
      var from = next ? ss : (other.sunset != null ? other.sunset : ss - 86400);
      var to = next ? (other.sunrise != null ? other.sunrise : sr + 86400) : sr;
      place(sun, null); place(moon, (now - from) / (to - from), instant);
    }
  }
  tick(true);
  var ready = window.TICPrayer && window.TICPrayer.ready;
  if (ready) ready.then(function (s) { state = s; tick(); }, function () { tick(); });
  setInterval(function () { tick(); }, 60000);
  addEventListener('resize', function () { tick(true); });
})();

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
 * The hero is ALWAYS in the deep-green family — dawn, day, dusk and night
 * are four dark-green gradients (warm horizon glow at dawn/dusk), so
 * data-sky is always "dark" and cream text reads at every hour (worst case,
 * cream over the day base plus its glow, is still past 4.5:1). No light
 * palette, no ink-on-cream flip for CSS to chase.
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
 * clock-only by Toronto hour, still showing a sun or a moon.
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
    dawn:  ['#0f2a19', '#173a22', '#1f4429', 'rgba(232,170,90,.34)',
            .3],
    day:   ['#142f1d', '#1f4429', '#265733', 'rgba(253,246,224,.16)',
            0],
    dusk:  ['#0f2a19', '#142f1d', '#1f4429', 'rgba(237,164,94,.36)',
            .55],
    night: ['#0a1f12', '#0f2a19', '#142f1d', 'rgba(156,201,138,.10)',
            1]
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
    hero.dataset.phase = next; hero.dataset.sky = 'dark'; // always: see header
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
    var y = h * (.38 - .26 * Math.sin(Math.PI * t)); // 38% at the ends, 12% at the top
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
  function tick(instant) {
    var now = Date.now() / 1000;
    moonPhase(now);
    var ad = state && state.adhan && state.adhan[state.today];
    var ok = state && (state.status === 'ok' || state.status === 'adhan-only') &&
             ad && ad.sunrise != null && ad.maghrib != null;
    hero.dataset.skyState = ok ? state.status : 'clock-only';
    if (!ok) { // Toronto clock only — a sun or a moon either way, never bare
      var p = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit',
        minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
        .forEach(function (x) { p[x.type] = x.value; });
      var hr = (+p.hour % 24) + (+p.minute) / 60;
      if (hr >= 6 && hr < 18) {
        paint(hr < 8 ? 'dawn' : hr < 16 ? 'day' : 'dusk');
        place(sun, (hr - 6) / 12, instant); place(moon, null);
      } else {
        paint('night');
        place(sun, null); place(moon, ((hr + 24 - 18) % 24) / 12, instant);
      }
      return;
    }
    var sr = ad.sunrise, ss = ad.maghrib; // Maghrib = sunset
    paint(now < sr - 2700 || now >= ss + 2700 ? 'night' :
          now < sr + 3600 ? 'dawn' : now < ss - 3600 ? 'day' : 'dusk');
    if (now >= sr && now <= ss) {
      place(sun, (now - sr) / (ss - sr), instant); place(moon, null);
    } else {
      /* Night progress, sunset -> sunrise, from the neighbouring day's real
         times when the month data has them. Clamped in place(), so the moon
         is on the arc from Maghrib to sunrise without exception. */
      var other = state.adhan[addDays(state.today, now >= ss ? 1 : -1)] || {};
      var from = now >= ss ? ss : (other.maghrib != null ? other.maghrib : ss - 86400);
      var to = now >= ss ? (other.sunrise != null ? other.sunrise : sr + 86400) : sr;
      place(sun, null); place(moon, (now - from) / (to - from), instant);
    }
  }
  tick(true);
  var ready = window.TICPrayer && window.TICPrayer.ready;
  if (ready) ready.then(function (s) { state = s; tick(); }, function () { tick(); });
  setInterval(function () { tick(); }, 60000);
  addEventListener('resize', function () { tick(true); });
})();

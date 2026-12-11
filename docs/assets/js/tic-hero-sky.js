/*
 * TIC living hero sky. Loaded by the static generator AFTER tic-prayer.js.
 * MARKUP (layers absolute inset 0; discs absolute 0/0, round, 48px mobile /
 * 64px desktop — CSS owns size, this file only moves them):
 * <section class="hero-sky" data-phase="night" data-sky="dark">
 *  <div class="hero-sky__gradient hero-sky__gradient--a"></div>
 *  <div class="hero-sky__gradient hero-sky__gradient--b"></div>
 *  <div class="hero-sky__stars"></div>
 *  <div class="hero-sky__bodies">sun + moon, clipped below the menu</div>
 *  <div class="hero-sky__content">Basmala, H1, prayer strip, CTAs</div>
 * </section>
 *
 * The hero follows the SITE theme (<html data-theme>, decided by
 * tic-theme-core.js + tic-theme.js — this file never re-decides it, so the
 * sky can never contradict the page): night is deep blue with stars,
 * dawn and dusk are dark and warm (deep green-plum into an amber horizon
 * glow), and day is a bright sunny sky (pale blue into a warm cream
 * horizon, sun glow, no stars). data-sky is "light" for day, else "dark";
 * CSS puts ink/deep-green hero text on the day sky and cream on the rest.
 * A preview override (?theme= or the tab's stored one) also parks the
 * matching disc on the arc (sun low at dawn/dusk, high by day, moon by
 * night) so previews are true.
 *
 * A body is ALWAYS visible and always inside the hero: the sun between
 * sunrise and Maghrib, the moon for the rest of the night. Both ride the
 * same clamped arc, edge-padded so the whole disc is always inside the
 * hero and measured clear of the Basmala/headline/lead lines and the
 * prayer strip (see place()). The moon's POSITION is night progress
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
    dawn:  ['#0a1d31', '#17394a', '#4a3a26', 'rgba(238,176,92,.38)',
            .3],  // blue into teal, amber horizon; cream text
    day:   ['#aedfec', '#d8f0ea', '#f8ecd0', 'rgba(255,205,80,.55)',
            0],   // bright sunny sky, warm cream horizon; ink text (CSS)
    dusk:  ['#061626', '#12314a', '#423126', 'rgba(237,164,94,.38)',
            .55], // dark warm, first stars; cream text
    night: ['#04101d', '#071a2c', '#0a2a33', 'rgba(0,157,168,.16)',
            1]    // deep blue, teal horizon, full stars
  };
  var shadow = document.createElement('div');
  shadow.style.cssText = 'position:absolute;inset:0;border-radius:50%;' +
    'background:rgba(5,20,38,.84)'; // .84, not opaque: a new moon still shows
  moon.style.overflow = 'hidden'; moon.appendChild(shadow);
  if (stars && !stars.children.length) { // static, seeded: same sky every visit
    var seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i < 90; i++) {
      var d = document.createElement('span'), r = rnd();
      var s = r < .60 ? 1 : r < .88 ? 1.5 : 2;
      d.style.cssText = 'position:absolute;border-radius:50%;background:' +
        (rnd() < .22 ? '#f7e8c8' : '#fbf8f1') + ';width:' + s + 'px;height:' + s +
        'px;opacity:' + (.16 + rnd() * .46).toFixed(2) +
        ';left:' + (rnd() * 100).toFixed(1) + '%;top:' + (rnd() * 85).toFixed(1) + '%' +
        (s >= 2 ? ';box-shadow:0 0 4px 1px rgba(251,248,241,.35)' : '');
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
  /* t = 0..1 across the arc, left (east) to right (west). The whole disc
     is always inside the hero with edge padding (never clipped by a
     viewport edge), and it never touches the Basmala, headline or lead:
     the actual rendered text LINES are measured (an h1 box is full width
     on a phone even though its centred lines are not), and if the arc
     point is too close the nearest clear point is used instead. The
     progress (t) is still the real prayer progress. null hides the body.
     The first placement never transitions, so a disc cannot fly in from
     the top-left corner. */
  function place(el, t, instant) {
    if (t == null) { el.style.opacity = 0; return; }
    t = Math.max(0, Math.min(1, t));
    var w = hero.clientWidth, h = hero.clientHeight;
    var r = (el.offsetWidth || 48) / 2;
    var pad = r + 14;              // disc edge stays 14px inside the hero
    var clear = r + 10;            // disc edge stays 10px off any text line
    /* The contact strip ends where the hero begins and the floating menu
       overlaps the hero by --header-h, so that is the header's bottom.
       The whole arc lives below it, disc AND glow (glow allowances match
       the box-shadows in site.css; the .hero-sky__bodies layer also clips
       at that line, so no faint shadow tail can stain the glass menu).
       t is untouched: still the real sunrise-to-Maghrib progress, just
       mapped into the sky that is actually free. */
    var header = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--header-h')) || 0;
    var glow = el === sun ? 28 : 22;
    var minX = pad, maxX = Math.max(pad, w - pad);
    var maxY = Math.max(pad, h - pad);
    var minY = Math.min(maxY, header + r + glow);
    var x = minX + (maxX - minX) * t;
    var ends = Math.min(maxY, Math.max(h * .30, minY + 36));
    var y = ends - (ends - minY) * Math.sin(Math.PI * t);
    var hr = hero.getBoundingClientRect(), rects = [];
    ['.basmala', 'h1', '.lead'].forEach(function (sel) {
      var n = hero.querySelector(sel);
      if (!n) return;
      var lines = [];
      try {
        var range = document.createRange();
        range.selectNodeContents(n);
        lines = Array.prototype.slice.call(range.getClientRects());
      } catch (e) { lines = []; }
      if (!lines.length) lines = [n.getBoundingClientRect()];
      lines.forEach(function (b) {
        if (b.width && b.height) rects.push({ l: b.left - hr.left, r: b.right - hr.left,
          t: b.top - hr.top, b: b.bottom - hr.top });
      });
    });
    /* The prayer strip is opaque and above the disc, so a disc behind it
       would simply vanish, and the CTAs are above it too: obstacles both. */
    ['.hero-prayer', '.hero-actions'].forEach(function (sel) {
      var n = hero.querySelector(sel);
      if (!n) return;
      var c = n.getBoundingClientRect();
      if (c.width && c.height) rects.push({ l: c.left - hr.left,
        r: c.right - hr.left, t: c.top - hr.top, b: c.bottom - hr.top });
    });
    function free(cx, cy) {
      return rects.every(function (b) {
        return cx + clear <= b.l || cx - clear >= b.r ||
               cy + clear <= b.t || cy - clear >= b.b;
      });
    }
    if (!free(x, y)) {
      /* Nearest clear point, searched first in the sky above the prayer
         strip, then the whole hero. 4px steps are plenty at this size. */
      var best = null;
      [Math.min(maxY, h * .48), maxY].forEach(function (limit) {
        if (best) return;
        for (var cy = minY; cy <= limit; cy += 4) {
          for (var cx = minX; cx <= maxX; cx += 4) {
            if (!free(cx, cy)) continue;
            var d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
            if (!best || d < best.d) best = { x: cx, y: cy, d: d };
          }
        }
      });
      if (best) { x = best.x; y = best.y; }
      else { x = t < .5 ? minX : maxX; y = minY; } // no clear sky: top corner
    }
    el.style.transition = still.matches || instant || !el._placed ? 'none'
      : 'transform 2000ms' + E + ',opacity 200ms' + E;
    /* Discs sit in the clipped bodies layer, whose top is the header's
       bottom, so hero coordinates shift up by that much. */
    el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + (y - header).toFixed(1) +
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
    if (T && T.override) { // preview (incl. stored): that sky, its disc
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
      if (hr >= 6 && hr < 18) { // nominal sunrise/sunset: all of it is day
        paint(siteTheme('day'));
        place(sun, (hr - 6) / 12, instant); place(moon, null);
      } else {
        paint(siteTheme(hr >= 5.25 && hr < 6 ? 'dawn'
          : hr >= 18 && hr < 18.75 ? 'dusk' : 'night'));
        place(sun, null); place(moon, ((hr + 24 - 18) % 24) / 12, instant);
      }
      return;
    }
    var sr = times.sunrise, ss = times.sunset;
    paint(siteTheme(T ? T.phaseAt(now, sr, ss) :
      now < sr - 2700 || now >= ss + 2700 ? 'night' :
      now < sr ? 'dawn' : now < ss ? 'day' : 'dusk'));
    if (now >= sr && now < ss) { // sun for exactly the daytime theme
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
  /* Instant, not a glide: prayer rendering can change the hero's height,
     and a 2s transition from the pre-data spot could cross the headline.
     Only the minute tick glides. */
  if (ready) ready.then(function (s) { state = s; tick(true); }, function () { tick(true); });
  setInterval(function () { tick(); }, 60000);
  addEventListener('resize', function () { tick(true); });
  /* Webfonts can rewrap the headline after first paint: re-measure the
     clear zone once they land, so the disc is clear of the final lines. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { tick(true); });
  /* A prayer-time headline swap rewraps the hero text: re-measure the
     clear zone when tic-headline.js says the transition has settled,
     instantly so the disc never glides across the new lines. */
  addEventListener('tic:headline-changed', function () { tick(true); });
})();

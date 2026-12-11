/* TIC prayer-time hero headline.
   The homepage headline (and only its text) changes exactly at each
   adhan from the same Toronto pipeline in tic-prayer.js. Iqamah is
   unpublished, so adhan is the boundary. No card, border or badge.
   Original community headline is the no-JS and source-failure fallback.

   Texts verified Dec 10, 2026 against Sunnah.com / Quran.com:
   Fajr Sahih Muslim 725a; Dhuhr excerpt Sahih al-Bukhari 615;
   Asr Sahih al-Bukhari 574; Maghrib Qur'an 2:152 (Sahih International);
   Isha excerpt Sahih Muslim 656a. */
(function () {
  'use strict';
  var TZ = 'America/Toronto';
  var KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  var REMINDERS = {
    fajr: { text: 'The two rak’ahs at dawn are better than this world and what it contains.',
      source: 'Sahih Muslim 725a' },
    dhuhr: { text: 'If they knew the reward of the Zuhr prayer in the early moments of its stated time, they would race for it.',
      source: 'Sahih al-Bukhari 615' },
    asr: { text: 'Whoever prays the two cool prayers (‘Asr and Fajr) will go to Paradise.',
      source: 'Sahih al-Bukhari 574' },
    maghrib: { text: 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.',
      source: 'Qur’an 2:152' },
    isha: { text: 'He who observed the ‘Isha’ prayer in congregation, it was as if he prayed up to midnight.',
      source: 'Sahih Muslim 656a' }
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(ms) {
    var m = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric',
      month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))
      .forEach(function (p) { m[p.type] = p.value; });
    return m.year + '-' + m.month + '-' + m.day;
  }
  function addDays(key, n) {
    var a = key.split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* Complete, ordered adhan boundaries, else null. TODAY must carry
     all five, explicitly: a missing Isha padded out by tomorrow's Fajr
     is five entries but not a day, and isFinite(null) is true, so null
     is excluded by name. Tomorrow's Fajr is the only optional entry.
     A partial day never drives a religious headline by guesswork. */
  function boundaries(adhan, today) {
    var t = (adhan || {})[today] || {};
    var has = function (o, k) { return !!o && o[k] != null && o[k] !== '' && isFinite(o[k]); };
    if (!KEYS.every(function (k) { return has(t, k); })) return null;
    var out = KEYS.map(function (k) {
      return { key: k, at: Number(t[k]) * 1000, day: today };
    });
    var tomorrow = addDays(today, 1), n = (adhan || {})[tomorrow];
    if (has(n, 'fajr')) out.push({ key: 'fajr', at: Number(n.fajr) * 1000, day: tomorrow });
    for (var i = 1; i < out.length; i++) if (out[i].at <= out[i - 1].at) return null;
    return out;
  }
  /* Exact boundary belongs to the NEW prayer. Before Fajr is Isha. */
  function periodAt(list, nowMs) {
    if (!list || !list.length) return null;
    var current = 'isha', next = null;
    list.forEach(function (e) {
      if (e.at <= nowMs) current = e.key;
      else if (!next) next = e;
    });
    return { key: current, next: next,
      delay: next ? Math.max(0, next.at - nowMs) : null };
  }
  window.TICHeadline = { _test: { reminders: REMINDERS, boundaries: boundaries,
    periodAt: periodAt, dayKey: dayKey, addDays: addDays } };

  var h1 = document.querySelector('[data-prayer-headline]');
  var source = document.querySelector('[data-prayer-headline-source]');
  if (!h1 || !window.TICPrayer) return;
  var shown = null, timer = null, animating = false, pending = null;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  function paint(key) {
    var r = REMINDERS[key];
    h1.textContent = '';
    r.text.split(' ').forEach(function (word, i) {
      var s = document.createElement('span');
      s.className = 'hero-headline__word';
      s.style.setProperty('--word-delay', Math.min(i * 28, 360) + 'ms');
      s.textContent = word;
      h1.appendChild(s);
      h1.appendChild(document.createTextNode(' '));
    });
    h1.classList.toggle('is-long', r.text.length > 82);
    if (source) source.textContent = r.source;
    shown = key;
  }
  /* The hero sky measures the headline's lines to keep the sun/moon
     clear of them, so it must re-measure once new text has settled. */
  function announce() {
    var e;
    try { e = new CustomEvent('tic:headline-changed'); }
    catch (err) { e = document.createEvent('Event'); e.initEvent('tic:headline-changed', false, false); }
    window.dispatchEvent(e);
  }
  function transition(key) {
    if (key === shown) return;
    if (animating) { pending = key; return; }
    if (reduced && reduced.matches) { paint(key); announce(); return; }
    animating = true;
    h1.classList.remove('is-entering'); h1.classList.add('is-leaving');
    if (source) source.classList.add('is-leaving');
    setTimeout(function () {              // out: 520ms, then a held breath
      setTimeout(function () {
        paint(key);
        h1.classList.remove('is-leaving');
        if (source) source.classList.remove('is-leaving');
        void h1.offsetWidth;              // restart word animation cleanly
        h1.classList.add('is-entering');
        if (source) source.classList.add('is-entering');
        setTimeout(function () {
          h1.classList.remove('is-entering');
          if (source) source.classList.remove('is-entering');
          animating = false;
          announce(); // final lines are on screen: sky re-measures now
          if (pending && pending !== shown) { var p = pending; pending = null; transition(p); }
          else pending = null;
        }, 1050);
      }, 130);
    }, 520);
  }
  function evaluate() {
    clearTimeout(timer);
    var s = window.TICPrayer.state || {};
    if (s.status !== 'ok' && s.status !== 'adhan-only') {
      /* Fallback stands, but not forever: tic-prayer.js retries a failed
         load with backoff, and this re-checks each minute so the
         headline picks the data up when it lands. */
      timer = setTimeout(evaluate, 60000); return;
    }
    var now = Date.now();
    var list = boundaries(s.adhan, dayKey(now));
    var p = periodAt(list, now);
    if (!p) { timer = setTimeout(evaluate, 60000); return; } // data may refresh
    transition(p.key);
    /* One precise timeout to the adhan itself, not a minute poll. If
       tomorrow's Fajr is missing, re-check in a minute for refreshed data. */
    timer = setTimeout(evaluate, p.delay == null ? 60000 : p.delay + 20);
  }
  window.TICPrayer.ready.then(evaluate).catch(function () {
    clearTimeout(timer); timer = setTimeout(evaluate, 60000);
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) evaluate(); // throttled hidden timers catch up
  });
  window.addEventListener('focus', evaluate);
})();

/*
 * TIC prayer pipeline — calculated adhan + human-approved iqamah.
 * Loaded by the static generator BEFORE tic-hero-sky.js. No dependencies.
 *
 * MARKUP CONTRACT (create only what the page uses; every hook is optional)
 * Table: <div data-prayer-table>
 *          <div data-prayer-row="fajr"><span data-tic-adhan="fajr"></span>
 *            <span data-iqamah-time="fajr"></span></div>
 *          ... sunrise, dhuhr, asr, maghrib, isha ...
 *          <div data-prayer-row="duha" data-duha-offset-minutes="20" hidden>
 *            <span data-tic-adhan="duha"></span></div></div>
 *        The Duha offset is read from that attribute, never guessed here;
 *        without it the Duha row stays hidden.
 * Status/date: [data-prayer-date], [data-prayer-state] (hidden when fine),
 *   [data-prayer-skeleton], [data-prayer-asof], [data-prayer-countdown].
 * Loading (STATIC markup, never blank): .loading-text / [data-prayer-loading]
 *   ("Loading prayer times…" in the top bar) and .skeleton /
 *   [data-prayer-skeleton] / [data-hero-skeleton] blocks. This file hides
 *   all of them the moment data resolves OR fails, and puts an honest
 *   sentence in [data-prayer-state] / [data-hero-state] on failure.
 * Top bar: either [data-topbar-prayer] (this file writes the whole line,
 *   e.g. "Fajr tomorrow 6:15 a.m. · in 8 h 02 min") or the shared
 *   [data-hero-next-name] / [data-hero-next-time] / [data-hero-countdown]
 *   spans. The name span already carries " tomorrow" when the next prayer
 *   is tomorrow, everywhere it appears (hero, top bar, display).
 * Hero card: [data-hero-card] containing [data-hero-date],
 *   [data-hero-next-name], [data-hero-next-time], [data-hero-next-label],
 *   [data-hero-countdown], [data-hero-adhan], [data-hero-now],
 *   [data-hero-asof], [data-hero-state], [data-hero-skeleton].
 * Jumu'ah, from the site data, rendered by the generator (one hidden item per jama'ah; no times
 *   are hardcoded here): <div data-jumuah-sitting data-order="1"
 *   data-khutbah="12:30 PM" data-iqamah="1:00 PM" hidden></div>
 * Monthly download (optional): [data-monthly-download] button plus
 *   [data-monthly-download-status]. No monthly table on the page: the
 *   button downloads a one-page PDF (iqamah if published, else adhan
 *   labelled as adhan), and stays disabled if the source is down.
 * CSS expected in the site stylesheet: .is-next highlight, skeleton blocks.
 * Config: window.TIC_CONFIG.prayer {adhanUrl}, injected by the generator
 * from src/config/site.config.json (safe public default below), plus
 * window.TIC_CONFIG.iqamahPeriods, inlined from src/data/iqamah.json:
 * admin-panel date ranges [{from, to, fajr, dhuhr, asr, maghrib, isha}]
 * with 24-hour HH:MM times. The panel is the ONLY iqamah source — the
 * unverified Railway API is not called, and no iqamah is cached; empty
 * periods mean unpublished.
 *
 * IF A SOURCE IS DOWN: iqamah unpublished or not covering today -> adhan
 * only, the "not been published yet" sentence ONCE in the prayer-table
 * notice (the hero just shows the adhan time), and the countdown counts
 * to that adhan and is labelled Adhan. Adhan down -> skeleton/error
 * state, never an old time or date. Invalid adhan -> the
 * table and card times are not rendered and the failed rule is logged.
 * Exposes window.TICPrayer.ready (Promise) and .state for tic-hero-sky.js.
 */
(function () {
  'use strict';
  var TZ = 'America/Toronto';
  var KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  var PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  var NAMES = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr',
    maghrib: 'Maghrib', isha: 'Isha', jumuah: "Jumu'ah" };
  var CFG = ((window.TIC_CONFIG || {}).prayer) || {};
  var AZAN = CFG.adhanUrl || 'https://azan.quran.et/v1/monthly?lat=43.6663&lng=-79.3857' +
    '&method=NorthAmerica&madhab=shafi&fajr_angle=15.0&isha_angle=15.0' +
    '&timezone=America%2FToronto';
  var AZAN_SIG = 'azan-v3|43.6663|-79.3857|NorthAmerica|shafi|15.0|15.0|' +
    'middleofthenight|nearest|' + TZ;
  var state = { status: 'loading', adhan: {}, iqamah: {} };
  window.TICPrayer = { state: state, ready: null };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parts(ms) {
    var m = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23' }).formatToParts(new Date(ms)).forEach(function (p) { m[p.type] = p.value; });
    return m;
  }
  function dayKey(ms) { var p = parts(ms == null ? Date.now() : ms); return p.year + '-' + p.month + '-' + p.day; }
  function addDays(key, n) {
    var a = key.split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* Toronto wall-clock time on a date -> Unix seconds, DST included. */
  function zonedEpoch(key, hh, mm) {
    var a = key.split('-').map(Number);
    var guess = Date.UTC(a[0], a[1] - 1, a[2], hh, mm);
    for (var i = 0; i < 2; i++) {
      var p = parts(guess);
      var shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
      guess += Date.UTC(a[0], a[1] - 1, a[2], hh, mm) - shown;
    }
    return Math.round(guess / 1000);
  }
  function fmt(sec) {
    if (sec == null) return '—';
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric',
      minute: '2-digit', hour12: true }).format(new Date(sec * 1000));
  }
  /* "Thursday, Dec 10, 2026" — short month on purpose: the long form wrapped
     the year onto its own line in the hero strip. */
  function dateOf(key, opts) {
    var a = key.split('-').map(Number);
    opts.timeZone = 'UTC';
    return new Intl.DateTimeFormat('en-CA', opts).format(new Date(Date.UTC(a[0], a[1] - 1, a[2])));
  }
  function longDate(key) {
    return dateOf(key, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function tableDate(key) { // "Thu, Dec 10" — monthly rows, phone-width safe
    return dateOf(key, { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function monthName(key) { return dateOf(key, { month: 'long', year: 'numeric' }); }
  function fetchJSON(url) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 8000);
    function done() { if (timer) clearTimeout(timer); }
    /* The timeout stays armed until the BODY is parsed, not just until
       the headers land: a stalled r.json() must abort too. */
    return fetch(url, { credentials: 'omit', cache: 'no-store',
      signal: ctl ? ctl.signal : undefined }).then(function (r) {
        if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
        return r.json();
      }).then(function (j) { done(); return j; },
              function (e) { done(); throw e; });
  }
  function cache(k, v) {
    try {
      if (v === undefined) { var s = localStorage.getItem(k); return s ? JSON.parse(s) : null; }
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function dropCache(k) { try { localStorage.removeItem(k); } catch (e) {} }
  /* isFinite(null) is true, so null/undefined are excluded explicitly. */
  function hasTime(t, k) { return !!t && t[k] != null && t[k] !== '' && isFinite(t[k]); }
  function completePrayers(t) {
    return PRAYERS.every(function (k) { return hasTime(t, k); });
  }
  /* Every calendar day of the month, every key present (and, for adhan,
     in order): anything less is a partial month, never cached and
     never labelled complete. */
  function completeMonth(days, ym, keys, check) {
    var a = String(ym).split('-').map(Number);
    if (!a[0] || !a[1]) return false;
    var last = new Date(Date.UTC(a[0], a[1], 0)).getUTCDate();
    for (var d = 1; d <= last; d++) {
      var t = (days || {})[ym + '-' + pad(d)];
      if (!t || !keys.every(function (k) { return hasTime(t, k); })) return false;
      if (check && validate(t)) return false;
    }
    return true;
  }
  function completeAdhanMonth(days, ym) { return completeMonth(days, ym, KEYS, true); }

  /* ---- Adhan. Verified shape: data.days[].times.<prayer>.timestamp.
     Maghrib is a real field in this response (and is sunset). ---- */
  function adhanMonth(ym) {
    var key = AZAN_SIG + '|' + ym, hit = cache(key);
    if (hit && hit.days && completeAdhanMonth(hit.days, ym)) return Promise.resolve(hit.days);
    if (hit) dropCache(key); // partial/invalid month cached by an older build
    var a = ym.split('-');
    return fetchJSON(AZAN + (AZAN.indexOf('?') < 0 ? '?' : '&') + 'year=' + a[0] + '&month=' + Number(a[1])).then(function (j) {
      var days = {};
      (((j || {}).data || {}).days || []).forEach(function (d) {
        if (!d.date || !d.times) return;
        days[d.date] = {};
        KEYS.forEach(function (k) {
          var t = d.times[k] || (k === 'maghrib' ? d.times.sunset : null); // maghrib = sunset if so keyed
          days[d.date][k] = t && isFinite(t.timestamp) ? Number(t.timestamp) : null;
          if (days[d.date][k] == null) console.warn('[TIC prayer] missing adhan field:', d.date, k);
        });
      });
      /* Only a complete, valid month is cached. A partial response is
         used for this load and refetched next time, never frozen in. */
      if (completeAdhanMonth(days, ym)) cache(key, { days: days });
      return days;
    });
  }

  /* ---- Iqamah. The admin panel is the only source: date ranges from
     src/data/iqamah.json, inlined as TIC_CONFIG.iqamahPeriods, e.g.
     {from:'2026-12-01', to:'2026-12-15', fajr:'06:30', ..., isha:'19:30'}
     with 24-hour HH:MM times. The old Railway API (shape never verified)
     is not called at all — empty periods mean unpublished, never a
     fetch, a cache, or a guess. scripts/validate-data.mjs gates panel
     saves in CI; the checks here mirror it so a bad inline can still
     never publish a wrong time. Fridays need nothing special: periods
     carry Dhuhr, and events() already swaps in the Jumu'ah sittings. */
  /* "06:30" / "18:07" / Jumu'ah markup's "12:30 PM" -> epoch seconds on
     that Toronto date, DST included. Anything else is null. */
  function parseTime(v, key) {
    if (typeof v !== 'string') return null;
    var m = v.trim().match(/^(\d{1,2}):([0-5]\d)\s*([AaPp][Mm])?$/);
    if (!m) return null;
    var hh = Number(m[1]);
    if (m[3]) {
      if (hh < 1 || hh > 12) return null;
      hh = hh % 12 + (/p/i.test(m[3]) ? 12 : 0);
    } else if (hh > 23) return null;
    return zonedEpoch(key, hh, Number(m[2]));
  }
  function realDate(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return false;
    var a = key.split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2]));
    return d.getUTCFullYear() === a[0] && d.getUTCMonth() === a[1] - 1 &&
      d.getUTCDate() === a[2];
  }
  /* Periods -> { 'YYYY-MM-DD': {fajr..isha epoch seconds} }, inclusive
     both ends, each day parsed in its own Toronto offset (a range across
     a DST change keeps its wall-clock times). A period is skipped whole
     when it is malformed — unreal or reversed dates, a time that is not
     strict 24-hour HH:MM, times not strictly increasing, Fajr not AM,
     Isha not PM — or when it overlaps an earlier accepted period (the
     validator rejects all of these in CI; skipping, not merging, means
     one bad advance period can never kill or corrupt today's). Optional
     start/end clamp the days built: load() asks only for the months on
     screen, so a far-future range costs nothing and is never rejected
     for its age or distance. */
  function expandIqamahPeriods(periods, start, end) {
    var days = {}, acceptedTo = null;
    if (!Array.isArray(periods)) return days;
    periods.slice().sort(function (a, b) {
      return String((a || {}).from).localeCompare(String((b || {}).from));
    }).forEach(function (p) {
      if (!p || !realDate(p.from) || !realDate(p.to) || p.from > p.to) return;
      var times = PRAYERS.map(function (k) { return p[k]; });
      if (!times.every(function (v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v || ''); })) return;
      if (times.some(function (v, i) { return i && v <= times[i - 1]; })) return;
      if (p.fajr >= '12:00' || p.isha < '12:00') return;
      if (acceptedTo && p.from <= acceptedTo) return; // overlap: first stands
      acceptedTo = p.to;
      var key = start && p.from < start ? start : p.from;
      var last = end && p.to > end ? end : p.to;
      for (; key <= last; key = addDays(key, 1)) {
        days[key] = {};
        PRAYERS.forEach(function (k) { days[key][k] = parseTime(p[k], key); });
      }
    });
    return days;
  }
  function monthEnd(ym) {
    var a = ym.split('-').map(Number);
    return ym + '-' + pad(new Date(Date.UTC(a[0], a[1], 0)).getUTCDate());
  }

  /* Sanity check, pipeline §5. A missing time is not a failed check: that
     cell renders "—" (§4). Present timestamps must be strictly in order,
     with Fajr AM and Maghrib/Isha PM. Matching 12-hour digits across AM
     and PM are not a collision: Toronto can legitimately have Fajr at
     6:07 AM and Isha at 6:07 PM. */
  function validate(t) {
    var prev = null, i, k;
    for (i = 0; i < KEYS.length; i++) {
      k = KEYS[i];
      if (t[k] == null) continue;
      if (prev != null && t[k] <= prev) return k + ' is not after the previous prayer';
      prev = t[k];
      var p = parts(t[k] * 1000), h = +p.hour % 24;
      if (k === 'fajr' && h >= 12) return 'Fajr is not AM';
      if ((k === 'maghrib' || k === 'isha') && h < 12) return NAMES[k] + ' is not PM';
    }
    return null;
  }

  function jumuah(key) {
    return $$('[data-jumuah-sitting]').map(function (el) {
      return { order: Number(el.getAttribute('data-order') || 0),
        khutbah: parseTime(el.getAttribute('data-khutbah'), key),
        iqamah: parseTime(el.getAttribute('data-iqamah'), key) };
    }).filter(function (s) { return s.iqamah; })
      .sort(function (a, b) { return a.order - b.order; });
  }
  function isFriday(key) {
    var a = key.split('-').map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay() === 5;
  }
  /* Ordered congregation events for a date; Friday swaps Dhuhr for the
     CMS Jumu'ah sittings when the CMS items are on the page. */
  function events(key) {
    var ad = state.adhan[key] || {}, iq = state.iqamah[key] || null, out = [];
    PRAYERS.forEach(function (k) {
      if (k === 'dhuhr' && isFriday(key) && jumuah(key).length) {
        jumuah(key).forEach(function (s, i) {
          out.push({ key: 'jumuah', name: NAMES.jumuah, date: key, adhan: s.khutbah,
            adhanLabel: 'Khutbah', iqamah: s.iqamah, sitting: i + 1 });
        });
      } else if (ad[k] != null || (iq && iq[k] != null)) {
        out.push({ key: k, name: NAMES[k], date: key, adhan: ad[k],
          adhanLabel: 'Adhan', iqamah: iq ? iq[k] : null });
      }
    });
    return out;
  }
  function setText(sel, text) { $$(sel).forEach(function (e) { e.textContent = text; }); }
  function show(sel, on) { $$(sel).forEach(function (e) { e.hidden = !on; }); }
  /* Static loading markup ("Loading prayer times…", skeleton blocks/rows)
     comes down on resolve AND on failure — display:none as well as hidden,
     so a skeleton class that sets display can never keep it on screen. */
  function hideLoading() {
    $$('.loading-text,[data-prayer-loading],[data-prayer-skeleton],' +
       '[data-hero-skeleton],[data-skeleton],.skeleton').forEach(function (e) {
      e.hidden = true; e.style.display = 'none';
    });
  }
  /* Whole-line top-bar hook, when the markup provides one. Returns how many
     were filled so the caller knows whether the shared spans must carry it. */
  function topbar(text) {
    var els = $$('[data-topbar-prayer]');
    els.forEach(function (e) {
      e.textContent = text; e.hidden = !text;
      if (text) e.style.removeProperty('display');
    });
    return els.length;
  }
  function countdown(sec) {
    var mins = Math.round((sec - Date.now() / 1000) / 60);
    if (mins < 1) return 'in less than a minute';
    if (mins < 60) return 'in ' + mins + ' min';
    return 'in ' + Math.floor(mins / 60) + ' h ' + pad(mins % 60) + ' min';
  }

  /* Pure state classification (unit-tested). No adhan for today ->
     'unavailable'; invalid adhan -> 'error'; adhan fine but today's
     iqamah missing or partial (any of the five null or absent) ->
     'adhan-only' (unpublished, with its notice); all five finite iqamah
     times covering today are 'ok'. Coverage is the only staleness test:
     the old 31-day approval-age gate is gone, so a month entered in the
     panel well in advance publishes the day it starts covering, and a
     period that has run out simply stops covering. An all-null row is
     not a published schedule. */
  function classify(o) {
    o = o || {};
    if (!o.adhanToday) return 'unavailable';
    if (validate(o.adhanToday)) return 'error';
    return completePrayers(o.iqamahToday) ? 'ok' : 'adhan-only';
  }
  /* Failure backoff (unit-tested): 2 min, 3, 4.5, then every 5 min. */
  function nextRetryMs(ms) { return Math.min(300000, Math.round(ms * 1.5)); }
  function monthlyData(days, today) {
    var ym = String(today || '').slice(0, 7);
    return Object.keys(days || {}).filter(function (k) { return k.slice(0, 7) === ym; })
      .sort().map(function (k) {
        return { key: k, cells: [tableDate(k)].concat(
          PRAYERS.map(function (n) { return fmt(days[k][n]); })) };
      });
  }
  function monthlyRows(days, today) {
    return monthlyData(days, today).map(function (r) { return r.cells; });
  }
  /* Monthly DOWNLOAD, never a table on the page (user, Dec 10 2026:
     the entire monthly timetable "makes it look ugly"). Same pipeline,
     same honesty as the old table: iqamah published -> iqamah rows;
     unpublished -> the month's ADHAN rows, labelled adhan in the status
     line AND inside the PDF. Nothing is invented; a dead/invalid source
     leaves the button disabled with an honest sentence, no fake file.
     The PDF is built by hand (one page, Helvetica, no dependency). */
  function pdfText(v) { // PDF literal string, plain ASCII only
    return String(v == null ? '' : v).replace(/—/g, '-').replace(/[’‘]/g, "'")
      .replace(/[^\x20-\x7E]/g, '').replace(/([\\()])/g, '\\$1');
  }
  function monthlyPdf(rows, meta) {
    var cols = [54, 168, 252, 336, 420, 500], y = 690, c = [];
    var text = function (x, yy, size, bold, v, rgb) {
      c.push((rgb || '0.08 0.09 0.06') + ' rg BT /' + (bold ? 'F2' : 'F1') + ' ' + size +
        ' Tf ' + x + ' ' + yy + ' Td (' + pdfText(v) + ') Tj ET');
    };
    c.push('0.12 0.27 0.16 rg 0 716 612 76 re f');            // deep-green header
    c.push('0.36 0.67 0.23 rg 0 712 612 4 re f');              // lime hairline
    text(54, 758, 20, true, 'Toronto Islamic Centre', '0.97 0.95 0.92');
    text(54, 736, 11, false, meta.title, '0.85 0.90 0.82');
    text(54, 696, 9, false, meta.source, '0.35 0.38 0.32');
    y = 672;
    ['Date', 'Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].forEach(function (h, i) {
      text(cols[i], y, 9, true, h.toUpperCase(), '0.12 0.27 0.16');
    });
    c.push('0.12 0.27 0.16 RG 0.8 w 54 ' + (y - 6) + ' m 558 ' + (y - 6) + ' l S');
    rows.forEach(function (r, n) {
      y -= 17;
      if (r.key === meta.today) c.push('0.89 0.94 0.86 rg 48 ' + (y - 4) + ' 516 16 re f');
      else if (n % 2) c.push('0.97 0.96 0.93 rg 48 ' + (y - 4) + ' 516 16 re f');
      r.cells.forEach(function (v, i) { text(cols[i], y, 10, i === 0 || r.key === meta.today, v); });
    });
    text(54, Math.max(36, y - 34), 8.5, false, meta.footer, '0.35 0.38 0.32');
    var stream = c.join('\n');
    var objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R ' +
        '/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
    var out = '%PDF-1.4\n', offsets = [];
    objs.forEach(function (o, i) {
      offsets.push(out.length);
      out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n';
    });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' +
      offsets.map(function (o) { return String(o).padStart(10, '0') + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    return out;
  }
  var monthly = null; // {rows, iqamah, partial} once data resolves; button stays off without it
  /* The PDF is labelled iqamah only for a COMPLETE iqamah month (every
     day, all five). Today published but the month partial falls back
     to the month's adhan, labelled adhan, with the gap stated. */
  function monthlyChoice(s) {
    if (s.status !== 'ok' && s.status !== 'adhan-only')
      return { rows: [], iqamah: false, partial: false };
    var iqamah = s.status === 'ok' &&
      completeMonth(s.iqamah, String(s.today).slice(0, 7), PRAYERS);
    return { rows: monthlyData(iqamah ? s.iqamah : s.adhan, s.today),
      iqamah: iqamah, partial: s.status === 'ok' && !iqamah };
  }
  function renderMonthly() {
    if (state.status === 'loading') return; // static loading markup stands
    var choice = monthlyChoice(state), rows = choice.rows, iqamah = choice.iqamah;
    monthly = rows.length ? choice : null;
    var msg = !rows.length ? 'Monthly prayer times could not be loaded — please check back.'
      : iqamah ? 'Iqamah times for ' + monthName(state.today) + ', Toronto. One clean PDF page.'
      : 'Adhan times for ' + monthName(state.today) + ', Toronto — ' +
        (choice.partial ? 'a complete iqamah schedule for this month has not been published yet.'
                        : 'this month’s iqamah times have not been published yet.');
    $$('[data-monthly-download-status]').forEach(function (e) { e.textContent = msg; });
    $$('[data-monthly-download]').forEach(function (b) {
      b.disabled = !monthly;
      if (b.getAttribute('data-wired')) return;
      b.setAttribute('data-wired', '1');
      b.addEventListener('click', function () {
        if (!monthly) return;
        try {
          var kind = monthly.iqamah ? 'Iqamah' : 'Adhan';
          var pdf = monthlyPdf(monthly.rows, { today: state.today,
            title: kind + ' times - ' + monthName(state.today) + ' - 817 Yonge St, Toronto',
            source: monthly.iqamah
              ? "Source: the centre's published iqamah schedule."
              : 'Source: calculated adhan (azan.quran.et, NorthAmerica, Toronto). ' +
                (monthly.partial ? 'A complete iqamah month is not published yet.'
                                 : 'Iqamah not published yet.'),
            footer: 'Toronto Islamic Centre - 817 Yonge St, Toronto - times can change; check the masjid display.' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
          a.download = 'TIC-prayer-times-' + state.today.slice(0, 7) + '-' + kind.toLowerCase() + '.pdf';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        } catch (e) {
          console.warn('[TIC prayer] monthly PDF failed:', e);
          $$('[data-monthly-download-status]').forEach(function (x) {
            x.textContent = 'The PDF could not be made — please check back.';
          });
        }
      });
    });
  }

  function render() {
    var today = state.today, ad = state.adhan[today];
    setText('[data-prayer-date],[data-hero-date]', longDate(today)); // known locally, never blank
    if (state.status === 'loading') { // skeletons stand, empty tables do not
      show('[data-prayer-table]', false); return;
    }
    hideLoading();
    renderMonthly();
    if (state.status === 'error' || !ad) {
      show('[data-prayer-table]', false);
      var msg = state.status === 'error'
        ? 'Prayer times could not be verified — please check back.'
        : 'Prayer times could not be loaded — please check back.';
      setText('[data-hero-next-name],[data-hero-next-time],[data-hero-next-label],' +
        '[data-hero-countdown],[data-hero-adhan],[data-hero-now],[data-hero-asof],' +
        '[data-prayer-asof],[data-prayer-countdown]', '');
      setText('[data-prayer-state],[data-hero-state]', msg);
      $$('[data-prayer-state]').forEach(function (e) { e.classList.remove('is-adhan-only'); });
      show('[data-prayer-state],[data-hero-state]', true);
      if (!topbar('Prayer times unavailable')) // legacy shared spans in the bar
        $$('.top-bar [data-hero-next-name]').forEach(function (e) { e.textContent = 'Prayer times unavailable'; });
      return;
    }
    show('[data-prayer-table]', true);
    var iq = state.iqamah[today] || null;
    KEYS.concat('duha').forEach(function (k) {
      var rows = $$('[data-prayer-row="' + k + '"]'), value = ad[k];
      if (k === 'duha') {
        var off = rows.length && Number(rows[0].getAttribute('data-duha-offset-minutes'));
        value = ad.sunrise != null && off > 0 ? ad.sunrise + off * 60 : null;
        rows.forEach(function (r) { r.hidden = value == null; });
      }
      $$('[data-tic-adhan="' + k + '"]').forEach(function (e) { e.textContent = fmt(value); });
      $$('[data-iqamah-time="' + k + '"]').forEach(function (e) {
        e.textContent = iq ? fmt(iq[k]) : '—';
      });
    });
    /* Unpublished iqamah is stated ONCE, in the prayer-table notice. The
       hero strip just shows the adhan time it is counting to. */
    var unpublished = state.status === 'adhan-only';
    setText('[data-prayer-state]', unpublished
      ? 'This month’s iqamah times have not been published yet — please check back.' : '');
    $$('[data-prayer-state]').forEach(function (e) {
      e.classList.toggle('is-adhan-only', unpublished); // display page hides only this notice
    });
    show('[data-prayer-state]', unpublished);
    setText('[data-hero-state]', ''); show('[data-hero-state]', false);
    /* Panel periods carry no approval date, so the as-of hooks stay
       empty rather than inventing one. */
    setText('[data-prayer-asof],[data-hero-asof]', '');
    show('[data-prayer-asof],[data-hero-asof]', false);

    var now = Date.now() / 1000;
    var list = events(today).concat(events(state.tomorrow));
    var at = function (e) { return e.iqamah != null ? e.iqamah : e.adhan; };
    var next = list.filter(function (e) { return at(e) != null && at(e) > now; })[0];
    var passed = events(today).filter(function (e) { return at(e) != null && at(e) <= now; });
    $$('[data-prayer-row]').forEach(function (r) { r.classList.remove('is-next'); });
    setText('[data-hero-now]', 'Now: ' + (passed.length ? passed[passed.length - 1].name : 'Isha'));
    if (!next) { // today's table is real; only tomorrow is missing
      setText('[data-hero-state]', 'Tomorrow’s times could not be loaded — please check back.');
      show('[data-hero-state]', true);
      setText('[data-hero-next-name],[data-hero-next-time],[data-hero-next-label],' +
        '[data-hero-countdown],[data-hero-adhan],[data-prayer-countdown]', '');
      if (!topbar('Today’s prayer times'))
        $$('.top-bar [data-hero-next-name]').forEach(function (e) { e.textContent = 'Today’s prayer times'; });
      return;
    }
    /* Highlight only a row that is actually next TODAY. After Isha the next
       prayer is tomorrow's Fajr, so today's Fajr row stays unhighlighted and
       every label says "Fajr tomorrow" — tomorrow's 6:15 next to today's
       6:14 is then a date change, not a contradiction. */
    var tomorrow = next.date !== today;
    if (!tomorrow) $$('[data-prayer-row="' + (next.key === 'jumuah' ? 'dhuhr' : next.key) + '"]')
      .forEach(function (r) { r.classList.add('is-next'); });
    var name = next.name + (tomorrow ? ' tomorrow' : '');
    var label = next.iqamah != null ? 'Iqamah' : 'Adhan';
    var when = at(next), cd = countdown(when);
    setText('[data-hero-next-name]', name);
    setText('[data-hero-next-label]', label);
    setText('[data-hero-next-time]', fmt(when));
    /* One clean meta line: label + countdown ("Adhan in 8 h 02 min"). The
       separate adhan line exists only when the big time is the iqamah, so
       "Adhan" is never printed twice with the same time. The countdown
       counts to the time on screen, adhan included — it is labelled. */
    var also = next.iqamah != null && next.adhan != null
      ? next.adhanLabel + ' ' + fmt(next.adhan) : '';
    setText('[data-hero-adhan]', also); show('[data-hero-adhan]', !!also);
    setText('[data-hero-countdown]', cd);
    setText('[data-prayer-countdown]', 'Next: ' + name + ' · ' + label + ' ' + fmt(when) + ' · ' + cd);
    show('[data-hero-countdown],[data-prayer-countdown]', true);
    topbar('Next: ' + name + ', ' + label.toLowerCase() + ' ' + fmt(when) + ' · ' + cd);
  }

  function load() {
    state.today = dayKey(); state.tomorrow = addDays(state.today, 1);
    if (state.status === 'loading') render(); // date in, static loading markup untouched
    var months = [state.today.slice(0, 7)];
    if (state.tomorrow.slice(0, 7) !== months[0]) months.push(state.tomorrow.slice(0, 7));
    var adhan = Promise.all(months.map(function (m) {
      return adhanMonth(m).then(function (d) { return { ym: m, days: d }; },
        function (e) { console.warn('[TIC prayer]', e); return null; });
    })).then(function (all) {
      all.forEach(function (r) {
        if (!r) return; // fetch failed: keep what we had, the retry tries again
        /* A successful refetch replaces its month outright, so a day the
           source has since corrected or dropped cannot linger. */
        Object.keys(state.adhan).forEach(function (k) {
          if (k.slice(0, 7) === r.ym) delete state.adhan[k];
        });
        Object.assign(state.adhan, r.days);
      });
    });
    /* Panel iqamah, synchronous and replaced outright on every load
       (midnight included): only the months on screen are expanded, empty
       periods are simply unpublished, and the retired Railway cache is
       dropped unread so no old schedule can resurface. */
    dropCache('tic-iqamah-v1');
    state.iqamah = expandIqamahPeriods((window.TIC_CONFIG || {}).iqamahPeriods,
      months[0] + '-01', monthEnd(months[months.length - 1]));
    return adhan.then(function () {
      var ad = state.adhan[state.today];
      state.status = classify({ adhanToday: ad, iqamahToday: state.iqamah[state.today] });
      if (state.status === 'error') console.error('[TIC prayer] validation failed:', validate(ad));
      /* Adhan-only keeps the covered days: expansion only ever builds
         complete days, so a period starting tomorrow can still be the
         next prayer after tonight's Isha while today stays adhan. */
      render();
      if (!state.timer) state.timer = setInterval(function () {
        if (dayKey() !== state.today) start(); else render();
      }, 30000); // countdown + Toronto-midnight refetch; data, not animation
      return state;
    });
  }
  /* A failed load is never permanent (a masjid display can sit on one
     page for days): while unavailable/error, refetch with backoff —
     2 min, 3, 4.5, then every 5 — until data lands. One load in flight
     at a time, so a retry, midnight and the first load cannot overlap. */
  var starting = null, retryTimer = null, retryMs = 120000;
  function start() {
    if (starting) return starting;
    clearTimeout(retryTimer); retryTimer = null;
    starting = load().then(function (s) {
      starting = null;
      if (s.status === 'unavailable' || s.status === 'error') {
        retryTimer = setTimeout(start, retryMs);
        retryMs = nextRetryMs(retryMs);
      } else retryMs = 120000;
      return s;
    }, function (e) { // load() catches its sources; this is the unexpected
      starting = null;
      console.warn('[TIC prayer]', e);
      retryTimer = setTimeout(start, retryMs);
      retryMs = nextRetryMs(retryMs);
      return state;
    });
    return starting;
  }
  window.TICPrayer._test = { validate: validate, classify: classify, fmt: fmt,
    parseTime: parseTime, zonedEpoch: zonedEpoch, dayKey: dayKey,
    addDays: addDays, monthlyRows: monthlyRows, monthlyPdf: monthlyPdf, longDate: longDate,
    completePrayers: completePrayers, completeMonth: completeMonth,
    completeAdhanMonth: completeAdhanMonth, monthlyChoice: monthlyChoice,
    expandIqamahPeriods: expandIqamahPeriods, monthEnd: monthEnd,
    nextRetryMs: nextRetryMs };
  window.TICPrayer.ready = document.readyState === 'loading'
    ? new Promise(function (res) { document.addEventListener('DOMContentLoaded', function () { res(start()); }); })
    : start();
})();

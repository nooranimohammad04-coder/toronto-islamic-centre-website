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
 * Hero card: [data-hero-card] containing [data-hero-date],
 *   [data-hero-next-name], [data-hero-next-time], [data-hero-next-label],
 *   [data-hero-countdown], [data-hero-adhan], [data-hero-now],
 *   [data-hero-asof], [data-hero-state], [data-hero-skeleton].
 * Jumu'ah, from the site data, rendered by the generator (one hidden item per jama'ah; no times
 *   are hardcoded here): <div data-jumuah-sitting data-order="1"
 *   data-khutbah="12:30 PM" data-iqamah="1:00 PM" hidden></div>
 * Monthly iqamah (optional): <table data-monthly-iqamah><tbody></tbody></table>
 *   plus [data-monthly-iqamah-status]; rows are Date, Fajr, Dhuhr, Asr,
 *   Maghrib, Isha for approved days in the current Toronto month only.
 * CSS expected in the site stylesheet: .is-next highlight, skeleton blocks.
 * Config: window.TIC_CONFIG.prayer {adhanUrl, iqamahBaseUrl}, injected by
 * the generator from src/config/site.config.json; safe public defaults below.
 *
 * IF A SOURCE IS DOWN: iqamah down/unpublished/stale -> adhan only plus a
 * visible "not been published yet" line, no iqamah countdown. Both down ->
 * skeleton/error state, never an old time or date. Invalid adhan -> the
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
  var state = { status: 'loading', adhan: {}, iqamah: {}, approvedAt: null };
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
  function longDate(key) {
    var a = key.split('-').map(Number);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'long',
      month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(Date.UTC(a[0], a[1] - 1, a[2])));
  }
  function fetchJSON(url) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 8000);
    return fetch(url, { credentials: 'omit', cache: 'no-store',
      signal: ctl ? ctl.signal : undefined }).then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
        return r.json();
      }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function cache(k, v) {
    try {
      if (v === undefined) { var s = localStorage.getItem(k); return s ? JSON.parse(s) : null; }
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }

  /* ---- Adhan. Verified shape: data.days[].times.<prayer>.timestamp.
     Maghrib is a real field in this response (and is sunset). ---- */
  function adhanMonth(ym) {
    var key = AZAN_SIG + '|' + ym, hit = cache(key);
    if (hit && hit.days) return Promise.resolve(hit.days);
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
      if (Object.keys(days).length) cache(key, { days: days });
      return days;
    });
  }

  /* ---- Iqamah. The Railway response shape is not in any spec and could
     not be verified while this was written, so this parser accepts the
     obvious shapes: an array, or data/items/rows/days/schedule; a row date
     in date/day; a prayer as "16:46", "4:46 PM", an ISO string, or an
     object with timestamp/time/local/local24. Confirm against the live
     app once before launch and delete the aliases it does not use. ---- */
  function parseTime(v, key) {
    if (v == null || v === '') return null;
    if (typeof v === 'object') {
      if (isFinite(v.timestamp)) return Number(v.timestamp);
      return parseTime(v.time || v.local24 || v.local, key);
    }
    if (typeof v === 'number') return v > 1e11 ? Math.round(v / 1000) : v;
    var s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) { var t = Date.parse(s); return isNaN(t) ? null : Math.round(t / 1000); }
    var m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?$/);
    if (!m) return null;
    var hh = Number(m[1]);
    if (m[3]) { var pm = /p/i.test(m[3]); hh = hh % 12 + (pm ? 12 : 0); }
    return zonedEpoch(key, hh, Number(m[2]));
  }
  function iqamahRange(ym) {
    var a = ym.split('-').map(Number);
    var last = new Date(Date.UTC(a[0], a[1], 0)).getUTCDate();
    var base = String(window.TIC_SCHEDULE_API || CFG.iqamahBaseUrl || 'https://iqamah-api-production.up.railway.app').replace(/\/$/, '');
    return fetchJSON(base + '/api/iqamah?from=' + ym + '-01&to=' + ym + '-' + pad(last))
      .then(function (j) {
        var rows = Array.isArray(j) ? j : (j.data || j.items || j.rows || j.days || j.schedule || []);
        var days = {}, approved = j.approved_at || j.approvedAt || j.as_of || j.asof || null;
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          var key = String(r.date || r.day || '').slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
          if (r.approved === false || (r.status && !/approved/i.test(r.status))) return;
          var src = r.times || r.iqamah || r;
          days[key] = {};
          PRAYERS.forEach(function (k) {
            days[key][k] = parseTime(src[k] != null ? src[k] : src[k === 'dhuhr' ? 'zuhr' : k], key);
          });
          approved = approved || r.approved_at || r.approvedAt || null;
        });
        return { days: days, approvedAt: approved };
      });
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
  function countdown(sec) {
    var mins = Math.round((sec - Date.now() / 1000) / 60);
    if (mins < 1) return 'in less than a minute';
    if (mins < 60) return 'in ' + mins + ' min';
    return 'in ' + Math.floor(mins / 60) + ' h ' + pad(mins % 60) + ' min';
  }

  /* Pure state classification (unit-tested). Both sources down or no
     adhan for today -> 'unavailable'; invalid adhan -> 'error'; adhan
     fine but iqamah missing for today or approved over 31 days ago ->
     'adhan-only' (unpublished); otherwise 'ok'. */
  function classify(o) {
    o = o || {};
    if (!o.adhanToday) return 'unavailable';
    if (validate(o.adhanToday)) return 'error';
    var stamp = o.approvedAt && Date.parse(o.approvedAt);
    var stale = stamp && (o.nowMs == null ? Date.now() : o.nowMs) - stamp > 31 * 864e5;
    return o.iqamahToday && !stale ? 'ok' : 'adhan-only';
  }
  function monthlyRows(iqamah, today) {
    var ym = String(today || '').slice(0, 7);
    return Object.keys(iqamah || {}).filter(function (k) { return k.slice(0, 7) === ym; })
      .sort().map(function (k) {
        return [longDate(k)].concat(PRAYERS.map(function (n) { return fmt(iqamah[k][n]); }));
      });
  }
  function renderMonthly() {
    $$('[data-monthly-iqamah]').forEach(function (wrap) {
      var body = wrap.tagName === 'TBODY' ? wrap : wrap.querySelector('tbody');
      var rows = state.status === 'ok' ? monthlyRows(state.iqamah, state.today) : [];
      if (body) {
        body.textContent = '';
        rows.forEach(function (cells) {
          var tr = document.createElement('tr');
          cells.forEach(function (c, i) {
            var td = document.createElement(i === 0 ? 'th' : 'td');
            if (i === 0) td.setAttribute('scope', 'row');
            td.textContent = c; tr.appendChild(td);
          });
          body.appendChild(tr);
        });
      }
      wrap.hidden = !rows.length;
      var msg = rows.length ? '' : state.status === 'loading'
        ? 'Monthly iqamah times are loading…'
        : 'This month’s iqamah times have not been published yet — please check back';
      $$('[data-monthly-iqamah-status]').forEach(function (e) { e.textContent = msg; e.hidden = !msg; });
    });
  }

  function render() {
    var today = state.today, ad = state.adhan[today];
    renderMonthly();
    if (state.status === 'error' || !ad) {
      show('[data-prayer-table]', false); show('[data-hero-skeleton]', state.status !== 'error');
      show('[data-prayer-skeleton]', state.status !== 'error');
      var msg = state.status === 'error'
        ? 'Prayer times could not be verified — please check back'
        : state.status === 'unavailable'
          ? 'Prayer times could not be loaded — please check back'
          : 'Prayer times are loading…';
      setText('[data-hero-date],[data-hero-next-name],[data-hero-next-time],' +
        '[data-hero-next-label],[data-hero-countdown],[data-hero-adhan],' +
        '[data-hero-now],[data-hero-asof],[data-prayer-date],[data-prayer-asof],' +
        '[data-prayer-countdown]', '');
      setText('[data-prayer-state],[data-hero-state]', msg);
      show('[data-prayer-state],[data-hero-state]', true);
      return;
    }
    show('[data-prayer-skeleton],[data-hero-skeleton]', false);
    show('[data-prayer-table]', true);
    setText('[data-prayer-date]', longDate(today));
    setText('[data-hero-date]', 'TODAY · ' + longDate(today));
    var iq = state.iqamah[today] || null;
    KEYS.concat('duha').forEach(function (k) {
      var row = $('[data-prayer-row="' + k + '"]'), value = ad[k];
      if (k === 'duha') {
        var off = row && Number(row.getAttribute('data-duha-offset-minutes'));
        value = ad.sunrise != null && off > 0 ? ad.sunrise + off * 60 : null;
        if (row) row.hidden = value == null;
      }
      $$('[data-tic-adhan="' + k + '"]').forEach(function (e) { e.textContent = fmt(value); });
      $$('[data-iqamah-time="' + k + '"]').forEach(function (e) {
        e.textContent = iq ? fmt(iq[k]) : '—';
      });
    });
    var unpublished = state.status === 'adhan-only';
    setText('[data-prayer-state],[data-hero-state]',
      unpublished ? 'This month’s iqamah times have not been published yet — please check back' : '');
    show('[data-prayer-state],[data-hero-state]', unpublished);
    setText('[data-prayer-asof],[data-hero-asof]', !unpublished && state.approvedAt
      ? 'Iqamah times as approved on ' + String(state.approvedAt).slice(0, 10) : '');

    var now = Date.now() / 1000;
    var list = events(today).concat(events(state.tomorrow));
    var at = function (e) { return e.iqamah != null ? e.iqamah : e.adhan; };
    var next = list.filter(function (e) { return at(e) != null && at(e) > now; })[0];
    var passed = events(today).filter(function (e) { return at(e) != null && at(e) <= now; });
    $$('[data-prayer-row]').forEach(function (r) { r.classList.remove('is-next'); });
    if (!next) return;
    if (next.date === today) {
      var nr = $('[data-prayer-row="' + (next.key === 'jumuah' ? 'dhuhr' : next.key) + '"]');
      if (nr) nr.classList.add('is-next');
    }
    setText('[data-hero-next-name]', next.name);
    setText('[data-hero-next-label]', next.iqamah != null ? 'Iqamah' : 'Adhan');
    setText('[data-hero-next-time]', fmt(at(next)));
    setText('[data-hero-adhan]', next.adhan != null ? next.adhanLabel + ' ' + fmt(next.adhan) : '');
    setText('[data-hero-now]', 'Now: ' + (passed.length ? passed[passed.length - 1].name : 'Isha'));
    /* No approved iqamah, no countdown: there is nothing honest to count to. */
    var cd = next.iqamah != null ? 'Iqamah ' + countdown(next.iqamah) : '';
    setText('[data-hero-countdown]', cd);
    setText('[data-prayer-countdown]', next.iqamah != null
      ? 'Next: ' + next.name + ' ' + countdown(next.iqamah) : '');
    show('[data-hero-countdown],[data-prayer-countdown]', !!cd);
  }

  function start() {
    state.today = dayKey(); state.tomorrow = addDays(state.today, 1);
    var months = [state.today.slice(0, 7)];
    if (state.tomorrow.slice(0, 7) !== months[0]) months.push(state.tomorrow.slice(0, 7));
    var adhan = Promise.all(months.map(function (m) {
      return adhanMonth(m).catch(function (e) { console.warn('[TIC prayer]', e); return {}; });
    })).then(function (all) { all.forEach(function (d) { Object.assign(state.adhan, d); }); });
    var iqamah = Promise.all(months.map(function (m) { return iqamahRange(m); }))
      .then(function (all) {
        all.forEach(function (r) {
          Object.assign(state.iqamah, r.days);
          state.approvedAt = state.approvedAt || r.approvedAt;
        });
        if (state.iqamah[state.today]) cache('tic-iqamah-v1',
          { days: state.iqamah, approvedAt: state.approvedAt });
      }).catch(function (e) {
        console.warn('[TIC prayer] iqamah unavailable:', e);
        var hit = cache('tic-iqamah-v1');           // outage fallback only
        if (hit && hit.days && hit.days[state.today]) {   // must cover today
          state.iqamah = hit.days; state.approvedAt = hit.approvedAt;
        }
      });
    return Promise.all([adhan, iqamah]).then(function () {
      var ad = state.adhan[state.today];
      state.status = classify({ adhanToday: ad, iqamahToday: state.iqamah[state.today],
        approvedAt: state.approvedAt });
      if (state.status === 'error') console.error('[TIC prayer] validation failed:', validate(ad));
      if (state.status === 'adhan-only') state.iqamah = {};
      render();
      if (!state.timer) state.timer = setInterval(function () {
        if (dayKey() !== state.today) start(); else render();
      }, 30000); // countdown + Toronto-midnight refetch; data, not animation
      return state;
    });
  }
  window.TICPrayer._test = { validate: validate, classify: classify, fmt: fmt,
    parseTime: parseTime, zonedEpoch: zonedEpoch, dayKey: dayKey,
    addDays: addDays, monthlyRows: monthlyRows };
  window.TICPrayer.ready = document.readyState === 'loading'
    ? new Promise(function (res) { document.addEventListener('DOMContentLoaded', function () { res(start()); }); })
    : start();
})();

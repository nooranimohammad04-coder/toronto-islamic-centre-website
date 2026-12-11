import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/assets/js/tic-prayer.js', import.meta.url), 'utf8');
const window = {};
const ctx = vm.createContext({
  window, console, setTimeout, clearTimeout, setInterval, clearInterval,
  fetch: () => Promise.reject(new Error('offline in tests')),
  localStorage: { getItem: () => null, setItem: () => {} },
  document: { readyState: 'loading', addEventListener: () => {},
    querySelector: () => null, querySelectorAll: () => [] },
});
vm.runInContext(code, ctx);
const T = window.TICPrayer._test;
const day = '2026-12-10';
const at = (h, m) => T.zonedEpoch(day, h, m);
// Toronto winter day: Fajr 6:07 AM and Isha 6:07 PM — same 12-hour digits.
const good = { fajr: at(6, 7), sunrise: at(7, 45), dhuhr: at(12, 15),
  asr: at(14, 30), maghrib: at(16, 44), isha: at(18, 7) };

test('matching AM/PM digits are valid (Fajr 6:07 AM, Isha 6:07 PM)', () => {
  assert.equal(T.validate(good), null);
  assert.match(T.fmt(good.fajr), /6:07/); assert.match(T.fmt(good.isha), /6:07/);
});
test('out-of-order and wrong AM/PM are rejected', () => {
  assert.ok(T.validate({ ...good, asr: at(11, 0) }));
  assert.ok(T.validate({ ...good, fajr: at(13, 0), sunrise: at(13, 30), dhuhr: at(14, 0), asr: at(15, 0) }));
  assert.equal(T.classify({ adhanToday: { ...good, isha: at(16, 0) } }), 'error');
});
test('missing Maghrib renders a dash, not a failure or a guess', () => {
  assert.equal(T.validate({ ...good, maghrib: null }), null);
  assert.equal(T.fmt(null), '—');
});
const iqamah = { fajr: at(6, 30), dhuhr: at(12, 30), asr: at(14, 45),
  maghrib: at(16, 50), isha: at(18, 30) };
test('iqamah unpublished, partial or all-null = adhan-only; coverage is the only gate', () => {
  assert.equal(T.classify({ adhanToday: good, iqamahToday: null }), 'adhan-only');
  assert.equal(T.classify({ adhanToday: good, iqamahToday: iqamah }), 'ok');
  // No approval-age gate: a stray old approvedAt changes nothing either way.
  assert.equal(T.classify({ adhanToday: good, iqamahToday: iqamah,
    approvedAt: '2025-01-01', nowMs: Date.parse('2026-12-10') }), 'ok');
  // All five finite or it is not published: one null, one absent, all null.
  for (const partial of [{ ...iqamah, isha: null }, { fajr: at(6, 30) },
      { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null }, {}]) {
    assert.equal(T.classify({ adhanToday: good, iqamahToday: partial }), 'adhan-only');
  }
});
const period = (from, to, over = {}) => ({ from, to, fajr: '06:30', dhuhr: '12:30',
  asr: '14:45', maghrib: '16:50', isha: '18:30', ...over });
test('panel periods expand to days, inclusive, 24-hour Toronto times', () => {
  const days = T.expandIqamahPeriods([period('2026-12-16', '2026-12-31', { fajr: '06:45' }),
    period('2026-12-01', '2026-12-15')]); // panel order need not be sorted
  assert.equal(Object.keys(days).length, 31);
  assert.equal(days[day].fajr, at(6, 30)); assert.equal(days[day].isha, at(18, 30));
  assert.equal(days['2026-12-15'].fajr, T.zonedEpoch('2026-12-15', 6, 30));
  assert.equal(days['2026-12-16'].fajr, T.zonedEpoch('2026-12-16', 6, 45)); // next period
  assert.equal(T.classify({ adhanToday: good, iqamahToday: days[day] }), 'ok');
  // Empty/absent periods are unpublished — no fetch, no cache, no guess.
  for (const none of [[], undefined, null, 'nonsense'])
    assert.equal(Object.keys(T.expandIqamahPeriods(none)).length, 0);
  // Bounds clamp the days built to the months on screen.
  const clamped = T.expandIqamahPeriods([period('2026-11-01', '2027-03-31')],
    '2026-12-01', T.monthEnd('2027-01'));
  assert.equal(Object.keys(clamped).length, 62);
  assert.ok(clamped['2026-12-01'] && clamped['2027-01-31'] && !clamped['2027-02-01']);
});
test('coverage, not age: advance months publish, run-out periods stop', () => {
  // Entered months ahead, covering a future February whole: kept, complete,
  // and 'ok' the day it covers — the 31-day gate would have rejected it.
  const days = T.expandIqamahPeriods([period('2027-02-01', '2027-02-28')]);
  assert.equal(T.completeMonth(days, '2027-02', ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']), true);
  assert.equal(T.classify({ adhanToday: good, iqamahToday: days['2027-02-10'] }), 'ok');
  assert.equal(days[day], undefined); // but it does not cover today
  assert.equal(T.classify({ adhanToday: good, iqamahToday: days[day] }), 'adhan-only');
  const ranOut = T.expandIqamahPeriods([period('2026-11-01', '2026-11-30')]);
  assert.equal(T.classify({ adhanToday: good, iqamahToday: ranOut[day] }), 'adhan-only');
});
test('malformed or overlapping periods are skipped whole, valid ones stand', () => {
  const days = T.expandIqamahPeriods([
    period('2026-12-01', '2026-12-15'),
    period('2026-12-10', '2026-12-20', { fajr: '05:00' }),   // overlaps: first stands
    period('2026-12-16', '2026-12-31', { isha: '07:30' }),   // Isha AM / out of order
    period('2027-02-01', '2027-02-30'),                       // unreal date
    period('2027-03-10', '2027-03-01'),                       // reversed
    period('2027-04-01', '2027-04-30', { fajr: '6:30' }),    // not strict HH:MM
    period('2027-05-01', '2027-05-31', { fajr: '13:00', dhuhr: '13:30' }), // Fajr PM
    period('2027-06-01', '2027-06-30', { asr: '12:30' }),    // not strictly increasing
    null, { from: '2027-07-01' },
  ]);
  assert.deepEqual(Object.keys(days).sort(),
    Array.from({ length: 15 }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0')));
  assert.equal(days[day].fajr, at(6, 30)); // never the overlapping 05:00
});
test('a period across the DST change keeps its wall-clock times', () => {
  const days = T.expandIqamahPeriods([period('2027-03-13', '2027-03-15')]); // springs forward Mar 14
  assert.match(T.fmt(days['2027-03-13'].fajr), /6:30/);
  assert.match(T.fmt(days['2027-03-15'].fajr), /6:30/);
  assert.equal(days['2027-03-15'].fajr - days['2027-03-13'].fajr, 47 * 3600); // one hour lost
});
test('monthly PDF iqamah only for a complete panel month', () => {
  const whole = T.expandIqamahPeriods([period('2026-12-01', '2026-12-31')]);
  const choice = T.monthlyChoice({ status: 'ok', today: day,
    adhan: { [day]: good }, iqamah: whole });
  assert.equal(choice.iqamah, true); assert.equal(choice.rows.length, 31);
  assert.match(choice.rows[9].cells[1], /6:30/); // iqamah Fajr, not 6:07 adhan
  const gappy = T.expandIqamahPeriods([period('2026-12-01', '2026-12-30')]);
  const fallback = T.monthlyChoice({ status: 'ok', today: day,
    adhan: { [day]: good }, iqamah: gappy });
  assert.equal(fallback.iqamah, false); assert.equal(fallback.partial, true);
});
test('only a complete valid month counts (cache + PDF label)', () => {
  const month = {};
  for (let d = 1; d <= 31; d++) {
    const k = '2026-12-' + String(d).padStart(2, '0'), z = (h, m) => T.zonedEpoch(k, h, m);
    month[k] = { fajr: z(6, 7), sunrise: z(7, 45), dhuhr: z(12, 15),
      asr: z(14, 30), maghrib: z(16, 44), isha: z(18, 7) };
  }
  assert.equal(T.completeAdhanMonth(month, '2026-12'), true);
  const missingDay = { ...month }; delete missingDay['2026-12-31'];
  assert.equal(T.completeAdhanMonth(missingDay, '2026-12'), false);
  assert.equal(T.completeAdhanMonth(
    { ...month, [day]: { ...good, maghrib: null } }, '2026-12'), false);
  assert.equal(T.completeAdhanMonth(
    { ...month, [day]: { ...good, isha: at(16, 0) } }, '2026-12'), false); // invalid
  // February is 28 days in 2027, not 31.
  assert.equal(T.completeMonth({}, '2027-02', ['fajr']), false);
});
test('partial iqamah month: PDF falls back to adhan, never labelled iqamah', () => {
  const choice = T.monthlyChoice({ status: 'ok', today: day,
    adhan: { [day]: good }, iqamah: { [day]: iqamah } });
  assert.equal(choice.iqamah, false); assert.equal(choice.partial, true);
  assert.match(choice.rows[0].cells[1], /6:07/); // adhan Fajr, not 6:30 iqamah
  assert.equal(T.monthlyChoice({ status: 'unavailable', today: day,
    adhan: {}, iqamah: {} }).rows.length, 0);
});
test('failure retry backoff: 2 min up to a 5 min cap', () => {
  assert.equal(T.nextRetryMs(120000), 180000);
  assert.equal(T.nextRetryMs(270000), 300000);
  assert.equal(T.nextRetryMs(300000), 300000);
});
test('adhan down = unavailable, never stale times', () => {
  assert.equal(T.classify({ adhanToday: null, iqamahToday: null }), 'unavailable');
  assert.equal(T.classify({}), 'unavailable');
});
test('monthly rows: current month only, missing cell is a dash', () => {
  const rows = T.monthlyRows({ '2026-12-10': { fajr: at(6, 30) },
    '2026-11-10': { fajr: at(6, 30) } }, day);
  assert.equal(rows.length, 1); assert.equal(rows[0].length, 6); assert.equal(rows[0][5], '—');
});
test('parseTime accepts 12h and 24h in Toronto time', () => {
  assert.equal(T.parseTime('6:07 PM', day), at(18, 7));
  assert.equal(T.parseTime('18:07', day), at(18, 7));
  assert.equal(T.parseTime('nonsense', day), null);
  assert.equal(T.parseTime('24:00', day), null);
  assert.equal(T.parseTime('13:00 PM', day), null);
  assert.equal(T.parseTime(null, day), null);
});
test('monthly PDF: real one-page PDF, 31 rows, exact xref, no invented fields', () => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ key: '2026-12-' + String(i + 1).padStart(2, '0'),
    cells: ['Thu, Dec ' + (i + 1), '6:07 a.m.', '12:15 p.m.', '2:30 p.m.', '4:44 p.m.', i ? '6:07 p.m.' : '—'] }));
  const pdf = T.monthlyPdf(rows, { today: day, title: 'Adhan times - December 2026 - 817 Yonge St, Toronto',
    source: 'Source: calculated adhan (azan.quran.et, NorthAmerica, Toronto).',
    footer: 'Toronto Islamic Centre' });
  assert.ok(pdf.startsWith('%PDF-1.4\n') && pdf.endsWith('%%EOF\n'));
  assert.ok(/^[\x00-\x7F]*$/.test(pdf), 'ASCII only, so string offsets are byte offsets');
  assert.match(pdf, /\/Count 1/); assert.match(pdf, /Adhan times/);
  assert.equal((pdf.match(/Thu, Dec /g) || []).length, 31);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  for (const [, off] of pdf.slice(xref).matchAll(/^(\d{10}) 00000 n/gm))
    assert.match(pdf.slice(Number(off)), /^\d 0 obj\n/);
});

/* Full load() against the generator contract: adhan fetched, iqamah read
   only from TIC_CONFIG.iqamahPeriods. Adhan fixture is built for whatever
   month the code asks for, so the test holds on any date. */
function loadPrayer(iqamahPeriods) {
  const urls = [];
  const window = { TIC_CONFIG: { iqamahPeriods } };
  vm.runInContext(code, vm.createContext({
    window, console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { readyState: 'complete', addEventListener: () => {},
      querySelector: () => null, querySelectorAll: () => [] },
    fetch: (url) => {
      urls.push(url);
      const [, y, m] = url.match(/year=(\d+)&month=(\d+)/).map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const days = Array.from({ length: last }, (_, i) => {
        const atUtc = (h, min) => ({ timestamp: Date.UTC(y, m - 1, i + 1, h, min) / 1000 });
        return { date: `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
          times: { fajr: atUtc(11, 7), sunrise: atUtc(12, 45), dhuhr: atUtc(17, 15),
            asr: atUtc(19, 30), maghrib: atUtc(21, 44), isha: atUtc(23, 7) } };
      });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: { days } }) });
    },
  }));
  return { window, urls };
}
test('load(): panel periods publish iqamah; empty = adhan-only, Railway never called', async () => {
  const empty = loadPrayer([]);
  const s0 = await empty.window.TICPrayer.ready;
  assert.equal(s0.status, 'adhan-only');
  assert.equal(Object.keys(s0.iqamah).length, 0);
  assert.ok(empty.urls.length >= 1 && empty.urls.every((u) => u.includes('azan.quran.et')),
    'only adhan is fetched: ' + empty.urls.join(' '));
  const covered = loadPrayer([period(s0.today, s0.today)]);
  const s1 = await covered.window.TICPrayer.ready;
  assert.equal(s1.status, 'ok');
  assert.match(T.fmt(s1.iqamah[s1.today].fajr), /6:30/);
  assert.ok(covered.urls.every((u) => !/railway/i.test(u)));
});

test('official December 2026 iqamah: exact ranges, Dec 11, complete PDF', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/iqamah.json', import.meta.url), 'utf8'));
  const days = T.expandIqamahPeriods(data.periods);
  assert.equal(Object.keys(days).length, 31);
  const hm = (d, k) => T.fmt(days['2026-12-' + String(d).padStart(2, '0')][k]);
  assert.match(hm(1, 'fajr'), /6:30/); assert.match(hm(2, 'fajr'), /6:40/);
  assert.match(hm(31, 'fajr'), /6:40/);
  for (const d of [1, 11, 31]) {
    assert.match(hm(d, 'dhuhr'), /12:45/);
    assert.match(hm(d, 'asr'), /3:00/);
    assert.match(hm(d, 'isha'), /7:00/);
  }
  const maghrib = {1:'4:47',2:'4:46',6:'4:46',7:'4:45',9:'4:45',10:'4:46',15:'4:46',
    16:'4:47',18:'4:47',19:'4:48',20:'4:48',21:'4:49',22:'4:49',23:'4:50',24:'4:50',
    25:'4:51',26:'4:52',27:'4:53',28:'4:53',29:'4:54',30:'4:55',31:'4:55'};
  for (const [d, t] of Object.entries(maghrib)) assert.ok(hm(Number(d), 'maghrib').includes(t), d);
  const today = '2026-12-11';
  assert.deepEqual(['fajr','dhuhr','asr','maghrib','isha'].map((k) =>
    T.fmt(days[today][k]).match(/\d+:\d+/)[0]), ['6:40','12:45','3:00','4:46','7:00']);
  const choice = T.monthlyChoice({ status: 'ok', today, adhan: { [today]: good }, iqamah: days });
  assert.equal(choice.iqamah, true); assert.equal(choice.rows.length, 31);
  assert.ok(choice.rows[10].cells.join(' ').includes('6:40'));
  assert.ok(choice.rows[10].cells.join(' ').includes('4:46'));
  assert.doesNotMatch(code, /iqamah[^'\n]*(?:not been published|not published yet)/i);
});

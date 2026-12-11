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
test('iqamah unpublished, partial, all-null or stale = adhan-only', () => {
  assert.equal(T.classify({ adhanToday: good, iqamahToday: null }), 'adhan-only');
  assert.equal(T.classify({ adhanToday: good, iqamahToday: iqamah,
    approvedAt: '2026-09-01', nowMs: Date.parse('2026-12-10') }), 'adhan-only');
  assert.equal(T.classify({ adhanToday: good, iqamahToday: iqamah,
    approvedAt: '2026-12-01', nowMs: Date.parse('2026-12-10') }), 'ok');
  // All five finite or it is not published: one null, one absent, all null.
  for (const partial of [{ ...iqamah, isha: null }, { fajr: at(6, 30) },
      { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null }, {}]) {
    assert.equal(T.classify({ adhanToday: good, iqamahToday: partial,
      approvedAt: '2026-12-01', nowMs: Date.parse('2026-12-10') }), 'adhan-only');
  }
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
test('both sources down = unavailable, never stale times', () => {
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
});
test('monthly PDF: real one-page PDF, 31 rows, exact xref, no invented fields', () => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ key: '2026-12-' + String(i + 1).padStart(2, '0'),
    cells: ['Thu, Dec ' + (i + 1), '6:07 a.m.', '12:15 p.m.', '2:30 p.m.', '4:44 p.m.', i ? '6:07 p.m.' : '—'] }));
  const pdf = T.monthlyPdf(rows, { today: day, title: 'Adhan times - December 2026 - 817 Yonge St, Toronto',
    source: 'Source: calculated adhan (azan.quran.et, NorthAmerica, Toronto). Iqamah not published yet.',
    footer: 'Toronto Islamic Centre' });
  assert.ok(pdf.startsWith('%PDF-1.4\n') && pdf.endsWith('%%EOF\n'));
  assert.ok(/^[\x00-\x7F]*$/.test(pdf), 'ASCII only, so string offsets are byte offsets');
  assert.match(pdf, /\/Count 1/); assert.match(pdf, /Adhan times/); assert.match(pdf, /Iqamah not published/);
  assert.equal((pdf.match(/Thu, Dec /g) || []).length, 31);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  for (const [, off] of pdf.slice(xref).matchAll(/^(\d{10}) 00000 n/gm))
    assert.match(pdf.slice(Number(off)), /^\d 0 obj\n/);
});

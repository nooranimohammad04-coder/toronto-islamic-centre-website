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
test('iqamah unpublished or stale = adhan-only', () => {
  assert.equal(T.classify({ adhanToday: good, iqamahToday: null }), 'adhan-only');
  assert.equal(T.classify({ adhanToday: good, iqamahToday: { fajr: at(6, 30) },
    approvedAt: '2026-09-01', nowMs: Date.parse('2026-12-10') }), 'adhan-only');
  assert.equal(T.classify({ adhanToday: good, iqamahToday: { fajr: at(6, 30) },
    approvedAt: '2026-12-01', nowMs: Date.parse('2026-12-10') }), 'ok');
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

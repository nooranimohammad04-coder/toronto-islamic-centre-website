import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/assets/js/tic-headline.js', import.meta.url), 'utf8');
const window = {};
vm.runInContext(code, vm.createContext({
  window, console, setTimeout, clearTimeout,
  document: { querySelector: () => null },
}));
const T = window.TICHeadline._test;
const sec = (s) => Date.parse(s) / 1000;
const adhan = {
  '2026-12-10': { fajr: sec('2026-12-10T11:07:00Z'), dhuhr: sec('2026-12-10T17:15:00Z'),
    asr: sec('2026-12-10T19:30:00Z'), maghrib: sec('2026-12-10T21:44:00Z'),
    isha: sec('2026-12-10T23:07:00Z') },
  '2026-12-11': { fajr: sec('2026-12-11T11:08:00Z') },
};
const list = T.boundaries(adhan, '2026-12-10');

test('headline period: before Fajr is Isha, exact adhan starts the new prayer', () => {
  assert.equal(T.periodAt(list, Date.parse('2026-12-10T11:06:59.999Z')).key, 'isha');
  assert.equal(T.periodAt(list, Date.parse('2026-12-10T11:07:00Z')).key, 'fajr');
  assert.equal(T.periodAt(list, Date.parse('2026-12-10T17:15:00Z')).key, 'dhuhr');
  assert.equal(T.periodAt(list, Date.parse('2026-12-10T23:07:00Z')).key, 'isha');
});
test('headline scheduling: delay is exactly to the next adhan, incl. tomorrow Fajr', () => {
  const p = T.periodAt(list, Date.parse('2026-12-10T21:43:30Z'));
  assert.equal(p.next.key, 'maghrib'); assert.equal(p.delay, 30000);
  const night = T.periodAt(list, Date.parse('2026-12-11T02:00:00Z'));
  assert.equal(night.key, 'isha'); assert.equal(night.next.key, 'fajr');
  assert.equal(night.delay, Date.parse('2026-12-11T11:08:00Z') - Date.parse('2026-12-11T02:00:00Z'));
});
test('partial or out-of-order adhan never drives the headline', () => {
  assert.equal(T.boundaries({ '2026-12-10': { fajr: 1 } }, '2026-12-10'), null);
  const bad = structuredClone(adhan); bad['2026-12-10'].asr = bad['2026-12-10'].dhuhr;
  assert.equal(T.boundaries(bad, '2026-12-10'), null);
  // All five TODAY: a missing/null Isha is not padded out by tomorrow's
  // Fajr (that was five entries), and isFinite(null) must not pass.
  const noIsha = structuredClone(adhan); delete noIsha['2026-12-10'].isha;
  assert.equal(T.boundaries(noIsha, '2026-12-10'), null);
  const nullIsha = structuredClone(adhan); nullIsha['2026-12-10'].isha = null;
  assert.equal(T.boundaries(nullIsha, '2026-12-10'), null);
  // Tomorrow's Fajr alone is optional.
  assert.equal(T.boundaries({ '2026-12-10': adhan['2026-12-10'] }, '2026-12-10').length, 5);
});
test('five verified reminders, each with a source', () => {
  assert.deepEqual(Object.keys(T.reminders), ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
  for (const r of Object.values(T.reminders)) { assert.ok(r.text.length > 40); assert.ok(r.source); }
  assert.match(T.reminders.maghrib.source, /2:152/);
});
test('Toronto day key crosses midnight in Toronto, not UTC', () => {
  assert.equal(T.dayKey(Date.parse('2026-12-11T04:59:00Z')), '2026-12-10');
  assert.equal(T.dayKey(Date.parse('2026-12-11T05:00:00Z')), '2026-12-11');
});

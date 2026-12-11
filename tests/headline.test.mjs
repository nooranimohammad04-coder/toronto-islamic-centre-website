import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/assets/js/tic-headline.js', import.meta.url), 'utf8');
/* The generator inlines src/data/headlines.json as TIC_CONFIG.headlines;
   the default load is that exact contract, data file and all. */
const shipped = JSON.parse(readFileSync(new URL('../src/data/headlines.json', import.meta.url), 'utf8'));
function load(...args) { // no argument = shipped data; undefined = no config at all
  const headlines = args.length ? args[0] : shipped;
  const window = headlines === undefined ? {} : { TIC_CONFIG: { headlines } };
  vm.runInContext(code, vm.createContext({
    window, console, setTimeout, clearTimeout,
    document: { querySelector: () => null },
  }));
  return window.TICHeadline._test;
}
const T = load();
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
test('shipped headlines.json: six verified reminders, each with a source', () => {
  assert.deepEqual(Object.keys(T.reminders), ['fajr', 'dhuhr', 'jumuah', 'asr', 'maghrib', 'isha']);
  for (const r of Object.values(T.reminders)) { assert.ok(r.text.length > 30); assert.ok(r.source); }
  assert.match(T.reminders.maghrib.source, /2:152/);
  assert.equal(T.reminders.fajr.text, shipped.fajr.text); // data verbatim, none hardcoded
});
test('panel headlines win: edited config is what paints, in prayer order', () => {
  const edited = structuredClone(shipped);
  edited.isha = { text: '  A panel-edited Isha reminder.  ', source: ' Panel source ' };
  edited.extra = { text: 'dropped', source: 'dropped' };
  const t = load(edited);
  assert.equal(t.reminders.isha.text, 'A panel-edited Isha reminder.'); // trimmed
  assert.equal(t.reminders.isha.source, 'Panel source');
  assert.deepEqual(Object.keys(t.reminders), ['fajr', 'dhuhr', 'jumuah', 'asr', 'maghrib', 'isha']);
});
test('absent, partial or invalid headlines = static tagline stands (null)', () => {
  assert.equal(load(undefined).reminders, null); // no TIC_CONFIG at all
  assert.equal(load(null).reminders, null);
  assert.equal(load({}).reminders, null);
  const bad = (mutate) => { const h = structuredClone(shipped); mutate(h); return load(h).reminders; };
  assert.equal(bad((h) => { delete h.asr; }), null);              // partial set
  assert.equal(bad((h) => { h.fajr.text = '   '; }), null);       // blank text
  assert.equal(bad((h) => { h.fajr.source = ''; }), null);        // no source
  assert.equal(bad((h) => { h.fajr.text = 42; }), null);          // not a string
  assert.equal(bad((h) => { h.fajr.text = 'x'.repeat(181); }), null); // hero limit
  assert.ok(bad((h) => { h.fajr.text = 'x'.repeat(180); }));     // at the limit is fine
});
test('Toronto day key crosses midnight in Toronto, not UTC', () => {
  assert.equal(T.dayKey(Date.parse('2026-12-11T04:59:00Z')), '2026-12-10');
  assert.equal(T.dayKey(Date.parse('2026-12-11T05:00:00Z')), '2026-12-11');
});

test('Friday Jumu\'ah headline replaces Dhuhr until Asr; weekday keeps Dhuhr', () => {
  const day = (d) => ({ fajr: sec(d+'T11:08:00Z'), dhuhr: sec(d+'T17:12:00Z'),
    asr: sec(d+'T19:22:00Z'), maghrib: sec(d+'T21:41:00Z'), isha: sec(d+'T23:07:00Z') });
  const fri = T.boundaries({ '2026-12-11': day('2026-12-11') }, '2026-12-11');
  assert.equal(T.isFriday('2026-12-11'), true);
  assert.equal(T.periodAt(fri, Date.parse('2026-12-11T17:11:59.999Z')).key, 'fajr');
  assert.equal(T.periodAt(fri, Date.parse('2026-12-11T17:12:00Z')).key, 'jumuah');
  assert.equal(T.periodAt(fri, Date.parse('2026-12-11T19:21:59.999Z')).key, 'jumuah');
  assert.equal(T.periodAt(fri, Date.parse('2026-12-11T19:22:00Z')).key, 'asr');
  assert.equal(T.periodAt(list, Date.parse('2026-12-10T17:15:00Z')).key, 'dhuhr');
  assert.equal(T.reminders.jumuah.source, 'Sahih Muslim 854b');
});

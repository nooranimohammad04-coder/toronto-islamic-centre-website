import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const core = readFileSync(new URL('../src/assets/js/tic-theme-core.js', import.meta.url), 'utf8');
const refine = readFileSync(new URL('../src/assets/js/tic-theme.js', import.meta.url), 'utf8');

/* Load the exact files the browser runs: core inline in <head>, then the
   deferred refinement. Fresh context per scenario, like prayer.test.mjs. */
function load(search = '', prayer = null) {
  const window = prayer ? { TICPrayer: prayer } : {};
  const document = { documentElement: { dataset: {}, style: {} },
    addEventListener: () => {}, hidden: false };
  const ctx = vm.createContext({ window, document, console,
    location: { search }, setInterval: () => 0, clearInterval: () => {} });
  vm.runInContext(core, ctx);
  if (prayer) vm.runInContext(refine, ctx);
  return { T: window.TICTheme, document };
}
const { T } = load();
const sec = (iso) => Date.parse(iso) / 1000;
// Toronto winter fixture: sunrise 7:45 AM EST, Maghrib 4:44 PM EST.
const sr = sec('2026-12-10T12:45:00Z'), ss = sec('2026-12-10T21:44:00Z');
const torontoMinutes = (s) => {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit',
    minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(s * 1000))
    .forEach((x) => { p[x.type] = x.value; });
  return (+p.hour % 24) * 60 + +p.minute;
};

test('phase boundaries are exact: night / dawn / day / dusk', () => {
  assert.equal(T.phaseAt(sr - 2701, sr, ss), 'night');
  assert.equal(T.phaseAt(sr - 2700, sr, ss), 'dawn');   // sunrise - 45m
  assert.equal(T.phaseAt(sr, sr, ss), 'dawn');
  assert.equal(T.phaseAt(sr + 3599, sr, ss), 'dawn');
  assert.equal(T.phaseAt(sr + 3600, sr, ss), 'day');    // sunrise + 60m
  assert.equal(T.phaseAt(ss - 3601, sr, ss), 'day');
  assert.equal(T.phaseAt(ss - 3600, sr, ss), 'dusk');   // sunset - 60m
  assert.equal(T.phaseAt(ss + 2699, sr, ss), 'dusk');
  assert.equal(T.phaseAt(ss + 2700, sr, ss), 'night');  // sunset + 45m
  assert.equal(T.phaseAt(sr, ss, sr), null);            // unusable times
  assert.equal(T.phaseAt(sr, null, ss), null);
});

test('solar calculation: Toronto December vs June, DST included', () => {
  const dec = T.solar(Date.parse('2026-12-10T17:00:00Z'));
  assert.ok(torontoMinutes(dec.sunrise) >= 7 * 60 + 30 && torontoMinutes(dec.sunrise) <= 7 * 60 + 55,
    'Dec sunrise ~7:42 EST, got ' + torontoMinutes(dec.sunrise));
  assert.ok(torontoMinutes(dec.sunset) >= 16 * 60 + 30 && torontoMinutes(dec.sunset) <= 16 * 60 + 55,
    'Dec sunset ~4:42 PM EST, got ' + torontoMinutes(dec.sunset));
  const jun = T.solar(Date.parse('2026-06-21T16:00:00Z'));
  assert.ok(torontoMinutes(jun.sunrise) >= 5 * 60 + 25 && torontoMinutes(jun.sunrise) <= 5 * 60 + 50,
    'Jun sunrise ~5:37 EDT, got ' + torontoMinutes(jun.sunrise));
  assert.ok(torontoMinutes(jun.sunset) >= 20 * 60 + 50 && torontoMinutes(jun.sunset) <= 21 * 60 + 15,
    'Jun sunset ~9:04 PM EDT, got ' + torontoMinutes(jun.sunset));
  assert.ok(jun.sunset - jun.sunrise > 15 * 3600);  // long summer day
  assert.ok(dec.sunset - dec.sunrise < 9.5 * 3600); // short winter day
});

test('solar day never rounds to a neighbour near Toronto midnight', () => {
  const noon = T.solar(Date.parse('2026-12-10T17:00:00Z'));
  for (const iso of ['2026-12-10T05:05:00Z', '2026-12-11T04:55:00Z']) { // 00:05 / 23:55 EST
    const s = T.solar(Date.parse(iso));
    assert.equal(s.sunrise, noon.sunrise); assert.equal(s.sunset, noon.sunset);
  }
  assert.equal(T.torontoDate(Date.parse('2026-12-10T04:55:00Z')).key, '2026-12-09');
});

test('inline core paints a theme + color-scheme before any stylesheet', () => {
  const { T: t, document } = load();
  assert.ok(['night', 'dawn', 'day', 'dusk'].includes(document.documentElement.dataset.theme));
  assert.equal(t.update(null, Date.parse('2026-12-10T08:00:00Z')), 'night'); // 3 AM EST
  assert.equal(document.documentElement.style.colorScheme, 'dark');
  assert.equal(t.update(null, Date.parse('2026-12-10T17:00:00Z')), 'day');   // noon EST
  assert.equal(document.documentElement.dataset.theme, 'day');
  assert.equal(document.documentElement.style.colorScheme, 'light');
});

test('?theme= override parsing: valid only, anywhere in the query', () => {
  assert.equal(T.parseOverride('?theme=day'), 'day');
  assert.equal(T.parseOverride('?kind=youth&theme=NIGHT'), 'night');
  assert.equal(T.parseOverride('?theme=%20dusk%20'), 'dusk');
  assert.equal(T.parseOverride('?theme=bogus'), null);
  assert.equal(T.parseOverride('?themes=day'), null);
  assert.equal(T.parseOverride(''), null);
  assert.equal(T.parseOverride('?theme='), null);
});

test('override wins over sun and prayer data, and stays', () => {
  const { T: t, document } = load('?theme=day');
  assert.equal(document.documentElement.dataset.theme, 'day');
  assert.equal(t.update({ sunrise: sr, sunset: ss }, (ss + 7200) * 1000), 'day');
  assert.equal(t.update(null, Date.parse('2026-12-10T08:00:00Z')), 'day');
});

test('adhan sunrise/Maghrib refine the theme; stale or down = solar', () => {
  const state = { status: 'ok', today: '2026-12-10',
    adhan: { '2026-12-10': { sunrise: sr, maghrib: sec('2026-12-10T23:00:00Z') } } };
  const { T: t } = load('', { state, ready: Promise.resolve(state) });
  const ms = Date.parse('2026-12-10T22:30:00Z'); // 5:30 PM: solar night, adhan dusk
  assert.equal(t.update(null, ms), 'night');
  assert.equal(t.update(t._test.prayerSun(ms), ms), 'dusk');
  state.today = '2026-12-09';                     // stale day never decides
  assert.equal(t._test.prayerSun(ms), null);
  state.today = '2026-12-10'; state.status = 'unavailable';
  assert.equal(t._test.prayerSun(ms), null);
  assert.equal(t.update(t._test.prayerSun(ms), ms), 'night'); // solar still flips it
});

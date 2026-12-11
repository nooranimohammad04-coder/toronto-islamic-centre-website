import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const core = readFileSync(new URL('../src/assets/js/tic-theme-core.js', import.meta.url), 'utf8');
const refine = readFileSync(new URL('../src/assets/js/tic-theme.js', import.meta.url), 'utf8');
const heroSky = readFileSync(new URL('../src/assets/js/tic-hero-sky.js', import.meta.url), 'utf8');
const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/assets/css/site.css', import.meta.url), 'utf8');

/* Load the exact files the browser runs: core inline in <head>, then the
   deferred refinement. Fresh context per scenario, like prayer.test.mjs. */
/* Shipped source is normal real time (FORCE_THEME = null, user Dec 10,
   2026), so every test loads it verbatim. */
function load(search = '', prayer = null, sessionStorage = undefined, source = core) {
  const window = prayer ? { TICPrayer: prayer } : {};
  const document = { documentElement: { dataset: {}, style: {} },
    addEventListener: () => {}, hidden: false };
  const ctx = vm.createContext({ window, document, console, sessionStorage,
    location: { search }, setInterval: () => 0, clearInterval: () => {} });
  vm.runInContext(source, ctx);
  if (prayer) vm.runInContext(refine, ctx);
  return { T: window.TICTheme, document };
}
/* One tab's sessionStorage, shared across simulated page loads. */
function tab(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { values,
    getItem: (k) => values.has(k) ? values.get(k) : null,
    setItem: (k, v) => values.set(k, String(v)),
    removeItem: (k) => values.delete(k) };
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
  assert.equal(T.phaseAt(sr - 1, sr, ss), 'dawn');
  assert.equal(T.phaseAt(sr, sr, ss), 'day');            // sunrise itself
  assert.equal(T.phaseAt(ss - 1, sr, ss), 'day');
  assert.equal(T.phaseAt(ss, sr, ss), 'dusk');           // sunset itself
  assert.equal(T.phaseAt(ss + 2699, sr, ss), 'dusk');
  assert.equal(T.phaseAt(ss + 2700, sr, ss), 'night');  // sunset + 45m
  assert.equal(T.phaseAt(sr, ss, sr), null);            // unusable times
  assert.equal(T.phaseAt(sr, null, ss), null);
});

test('Dec 11, 2026 Toronto: daylight is day from sunrise to sunset', () => {
  // Reported live that morning: sunrise 7:41 AM EST, Maghrib/sunset 4:41 PM.
  const sunrise = sec('2026-12-11T12:41:00Z'), sunset = sec('2026-12-11T21:41:00Z');
  const at = (utc) => T.phaseAt(sec('2026-12-11T' + utc + ':00Z'), sunrise, sunset);
  assert.equal(at('12:20'), 'dawn');  // 7:20 AM EST
  assert.equal(at('13:32'), 'day');   // 8:32 AM EST, the reported bug
  assert.equal(at('14:08'), 'day');   // 9:08 AM EST laptop screenshot
  assert.equal(at('17:00'), 'day');   // noon EST
  assert.equal(at('22:00'), 'dusk');  // 5:00 PM EST
  assert.equal(at('23:00'), 'night'); // 6:00 PM EST
  // The hero sun is shown for that same daytime interval, and its
  // core-absent fallback uses the same boundaries; the deferred theme
  // file carries no second copy, it delegates to this decision.
  assert.match(heroSky, /now < sr \? 'dawn' : now < ss \? 'day' : 'dusk'/);
  assert.match(heroSky, /if \(now >= sr && now < ss\)/);
  assert.doesNotMatch(heroSky, /sr \+ 3600|ss - 3600/);
  assert.match(refine, /T\.update\(prayerSun\(ms\), ms\)/);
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
  assert.equal(document.documentElement.style.colorScheme, 'only dark');
  assert.equal(t.update(null, Date.parse('2026-12-10T17:00:00Z')), 'day');   // noon EST
  assert.equal(document.documentElement.dataset.theme, 'day');
  assert.equal(document.documentElement.style.colorScheme, 'only light');
});

test('?theme= override parsing: valid only, anywhere in the query', () => {
  assert.equal(T.parseOverride('?theme=day'), 'day');
  assert.equal(T.parseOverride('?kind=youth&theme=NIGHT'), 'night');
  assert.equal(T.parseOverride('?theme=%20dusk%20'), 'dusk');
  assert.equal(T.parseOverride('?theme=bogus'), null);
  assert.equal(T.parseOverride('?theme=auto'), null); // auto clears, never a theme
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

test('preview persists across pages in the tab; ?theme=auto clears it', () => {
  const store = tab();
  const prayer = { state: { status: 'ok', today: '2026-12-10',
    adhan: { '2026-12-10': { sunrise: sr, maghrib: ss } } },
    ready: Promise.resolve() };
  // Landing page sets it; a plain internal link (no query) keeps it,
  // and the deferred prayer refinement must not re-decide it either.
  assert.equal(load('?theme=day', null, store).document.documentElement.dataset.theme, 'day');
  const next = load('', prayer, store);
  assert.equal(next.T.override, 'day'); // hero disc reads this same override
  assert.equal(next.document.documentElement.dataset.theme, 'day');
  assert.equal(next.document.documentElement.style.colorScheme, 'only light');
  assert.equal(next.T.update({ sunrise: sr, sunset: ss }, (ss + 7200) * 1000), 'day');
  // A new valid preview replaces it; an invalid one changes nothing.
  assert.equal(load('?theme=dusk', null, store).T.override, 'dusk');
  assert.equal(load('?theme=bogus', null, store).T.override, 'dusk');
  assert.equal(load('', null, store).document.documentElement.dataset.theme, 'dusk');
  // auto (any case) clears the tab and real time decides again.
  const auto = load('?theme=%20AUTO%20', null, store);
  assert.equal(auto.T.override, null);
  assert.equal(store.values.size, 0);
  assert.equal(auto.T.update(null, Date.parse('2026-12-10T08:00:00Z')), 'night');
  assert.equal(load('', null, store).T.override, null);
});

test('no preview, bogus storage, or blocked storage = real time', () => {
  assert.equal(load('', null, tab()).T.override, null);
  const bogus = tab({ 'tic-theme-override': 'purple' });
  const t = load('', null, bogus);
  assert.equal(t.T.override, null);
  assert.equal(bogus.values.size, 0); // bogus value dropped, never painted
  assert.equal(t.T.update(null, Date.parse('2026-12-10T17:00:00Z')), 'day');
  const blocked = { getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); } };
  assert.equal(load('?theme=day', null, blocked).T.override, 'day'); // this page still previews
  assert.equal(load('?theme=auto', null, blocked).T.override, null);
  assert.equal(load('', null, blocked).T.override, null);
});

test('adhan sunrise/Maghrib refine the theme; stale or down = solar', () => {
  const state = { status: 'ok', today: '2026-12-10',
    adhan: { '2026-12-10': { sunrise: sr, maghrib: sec('2026-12-10T23:00:00Z') } } };
  const { T: t } = load('', { state, ready: Promise.resolve(state) });
  const ms = Date.parse('2026-12-10T23:30:00Z'); // 6:30 PM: solar night, adhan dusk (sunset 6 PM)
  assert.equal(t.update(null, ms), 'night');
  assert.equal(t.update(t._test.prayerSun(ms), ms), 'dusk');
  state.today = '2026-12-09';                     // stale day never decides
  assert.equal(t._test.prayerSun(ms), null);
  state.today = '2026-12-10'; state.status = 'unavailable';
  assert.equal(t._test.prayerSun(ms), null);
  assert.equal(t.update(t._test.prayerSun(ms), ms), 'night'); // solar still flips it
});

test('shipped FORCE_THEME is null: normal Toronto real time everywhere', () => {
  assert.match(core, /var FORCE_THEME = null;/);
  const prayer = { state: { status: 'ok', today: '2026-12-10',
    adhan: { '2026-12-10': { sunrise: sr, maghrib: ss } } },
    ready: Promise.resolve() };
  // Plain page, verbatim shipped code: nothing forced, the sun decides,
  // and the prayer refinement may move it.
  const { T: t, document } = load('', prayer, tab(), core);
  assert.equal(t.forceTheme, null);
  assert.equal(t.override, null);
  assert.equal(t.update(null, Date.parse('2026-12-10T08:00:00Z')), 'night'); // 3 AM EST
  assert.equal(document.documentElement.style.colorScheme, 'only dark');
  assert.equal(t.update(null, Date.parse('2026-12-10T17:00:00Z')), 'day');   // noon EST
  assert.equal(document.documentElement.style.colorScheme, 'only light');
  assert.equal(t.update({ sunrise: sr, sunset: ss }, (ss + 7200) * 1000), 'night');
  // Only an explicit ?theme= preview (or one stored in this tab) overrides,
  // and ?theme=auto hands the site straight back to real time.
  assert.equal(load('?theme=day', null, tab(), core).T.override, 'day');
  const store = tab({ 'tic-theme-override': 'day' });
  assert.equal(load('', null, store, core).T.override, 'day');
  const auto = load('?theme=auto', null, store, core);
  assert.equal(auto.T.override, null);
  assert.equal(auto.T.update(null, Date.parse('2026-12-10T08:00:00Z')), 'night');
});

test('forced-dark recolourers are told the site has its own themes', () => {
  // Dec 11, 2026 laptop screenshot: real-time day (colour logo, sun at
  // the 9:08 AM arc position) recoloured brown/black with white text —
  // impossible from this CSS, where day is ink text and dark hides the
  // colour logo. Discrete palettes only; no solar-altitude interpolation.
  assert.match(build, /<meta name="color-scheme" content="light dark">\s*<meta name="darkreader-lock">/);
  assert.match(css, /html\[data-theme=day\]\{\s*color-scheme:only light;/);
  assert.match(heroSky, /day:\s+\['#aedfec', '#d8f0ea', '#f8ecd0'/);
  assert.match(css, /html\[data-theme=day\] \.hero-sky__content h1\{color:var\(--ink\)\}/);
});

test('masjid blue/green sun and moon, red only a tiny divider dot', () => {
  assert.match(heroSky, /night: \['#04101d', '#071a2c', '#0a2a33'/);
  assert.match(css, /--masjid-blue:#009da8; --masjid-green:#5daa3a/);
  assert.match(css, /\.hero-divider::after\{[^}]*width:6px;height:6px;[^}]*var\(--masjid-red\)/);
  assert.match(css, /html\[data-theme=day\] \.basmala,[^}]*color:var\(--teal-ink\)/);
  assert.match(css, /\.nav-donate,\.button--donate\{\s*background:linear-gradient\(135deg,#00707a,#1f5c35\)/);
  assert.match(build, /class="hero-divider" aria-hidden="true"/);
});

test('exact original green lattice, green footer, no pattern variants', () => {
  const svg = readFileSync(new URL('../src/assets/images/pattern-lattice-original.svg', import.meta.url), 'utf8');
  // Decoded unchanged from the centre stylesheet's .pattern-lattice.
  assert.match(svg, /width='96' height='96'/);
  assert.match(svg, /M 1503\.88,451\.762 1371\.56,584\.059/);
  assert.match(svg, /transform='matrix\(0\.1062241,0,0,-0\.1062241,-63\.7344,96\.0053\)'/);
  assert.match(svg, /stroke='#9CC98A' stroke-width='7'/);
  assert.match(css, /--tic-pattern:url\("\.\.\/images\/pattern-lattice-original\.svg"\)/);
  assert.match(css, /\.hero-sky__lattice\{[^}]*background-size:96px 96px;[^}]*opacity:\.24;/);
  assert.match(css, /\.footer::before\{[^}]*background-size:96px 96px;[^}]*opacity:\.48\}/);
  assert.match(css, /linear-gradient\(160deg,#07545e 0%,#0d4f3c 52%,#14532d 100%\)/);
  assert.doesNotMatch(css, /--tic-mark/);
});

test('footer dark glass veil is a soft gradient, copy above it', () => {
  assert.match(css, /\.footer::after\{[^}]*z-index:1;[^}]*radial-gradient\(ellipse 78% 42% at 14% -8%,\s*rgba\(184,230,201,\.07\)/);
  assert.match(css, /linear-gradient\(180deg,rgba\(3,31,34,\.30\) 0,\s*rgba\(3,25,24,\.38\) 44px,rgba\(3,27,23,\.42\) 52%,\s*rgba\(4,30,21,\.48\) 100%\)/);
  assert.match(css, /box-shadow:inset 0 1px 0 rgba\(255,255,255,\.26\)/);
  assert.match(css, /-webkit-backdrop-filter:blur\(2px\);backdrop-filter:blur\(2px\)/);
  assert.match(css, /\.footer>\.container\{position:relative;z-index:2\}/);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{\s*\.footer::after\{-webkit-backdrop-filter:none;backdrop-filter:none;/);
  assert.match(css, /\.footer \.footer__heading,[^}]*color:#c9e7bc/);
});

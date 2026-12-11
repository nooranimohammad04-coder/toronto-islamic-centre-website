// Content guard for admin-panel saves. Runs in CI before build/deploy.
// A bad save fails here and the live site stays on the last good version.
// Pages CMS checks required fields/patterns; this checks what it cannot:
// duplicate slugs, real calendar dates, loan maths, iqamah order/overlap.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const err = (m) => errors.push(m);
const load = (p, fallback, required = false) => {
  if (!existsSync(join(ROOT, p))) { if (required) err(`${p} is missing`); return fallback; }
  try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); }
  catch (e) { err(`${p} is not valid JSON: ${e.message}`); return fallback; }
};
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME24 = /^([01]\d|2[0-3]):[0-5]\d$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';
// Uploads land in src/assets/images (.pages.yml media output). No slashes
// after the folder, no "..", image extension only — cannot escape the folder.
const UPLOAD = /^assets\/images\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp|avif)$/i;
function checkUpload(who, k, v) {
  if (v === undefined || v === null || v === '') return;
  if (typeof v !== 'string' || !UPLOAD.test(v) || v.includes('..')) err(`${who}: ${k} must be an uploaded image, got "${v}"`);
  else if (!existsSync(join(ROOT, 'src', v))) err(`${who}: uploaded image missing from repo: src/${v}`);
}
const realDate = (s) => {
  if (!DATE.test(s || '')) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

function collection(file, items, { titleKey = 'name', dateKey = null } = {}) {
  if (!Array.isArray(items)) { err(`${file} must be a list`); return; }
  const seen = new Set();
  items.forEach((it, i) => {
    const who = `${file} #${i + 1} (${it?.[titleKey] || it?.slug || 'unnamed'})`;
    if (!isObj(it)) { err(`${file} #${i + 1}: must be an object`); return; }
    if (!nonEmpty(it[titleKey])) err(`${who}: missing ${titleKey}`);
    // Drafts are validated like live items (CMS requires the same fields),
    // so unticking Draft can never publish a broken/duplicate page.
    for (const k of ['draft', 'featured', 'pinned', 'showOnHomepage', 'formEnabled'])
      if (it[k] !== undefined && typeof it[k] !== 'boolean') err(`${who}: ${k} must be true or false`);
    for (const k of ['order', 'capacity', 'registered'])
      if (it[k] !== undefined && it[k] !== null && !(Number.isFinite(it[k]) && it[k] >= 0)) err(`${who}: ${k} must be a number`);
    if (it.ctaPath && !/^[a-z0-9][a-z0-9\/-]*$/.test(it.ctaPath)) err(`${who}: ctaPath must be a page on this site, e.g. prayer/`);
    if (!SLUG.test(it?.slug || '')) err(`${who}: bad slug "${it?.slug}"`);
    if (seen.has(it?.slug)) err(`${who}: duplicate slug "${it.slug}" — two pages cannot share one address`);
    seen.add(it?.slug);
    if (dateKey && !realDate(it?.[dateKey])) err(`${who}: ${dateKey} must be a real date YYYY-MM-DD, got "${it?.[dateKey]}"`);
    for (const k of ['poster', 'url'])
      if (it[k] && !(typeof it[k] === 'string' && /^https:\/\//.test(it[k]))) err(`${who}: ${k} must start https://`);
    for (const k of Object.keys(it)) if (k.endsWith('Upload')) checkUpload(who, k, it[k]);
  });
}

collection('programs.json', load('src/data/programs.json', [], true));
collection('events.json', load('src/data/events.json', [], true), { dateKey: 'date' });
collection('announcements.json', load('src/data/announcements.json', [], true), { dateKey: 'postedOn' });
collection('videos.json', load('src/data/videos.json', [], true), { titleKey: 'title' });

const siteRaw = load('src/data/site.json', {}, true);
const site = isObj(siteRaw) ? siteRaw : (err('site.json must be an object'), {});
for (const k of ['name', 'tagline', 'phoneDisplay', 'email']) if (!site[k]) err(`site.json: missing ${k}`);
for (const k of ['street', 'city', 'province', 'postalCode', 'full'])
  if (!site.address?.[k]) err(`site.json: missing address.${k}`);
const L = site.loan || {};
// Real numbers only: Number(null/'') is 0, which would pass a blanked field.
for (const k of ['lent', 'repaid', 'due']) if (!(Number.isFinite(L[k]) && L[k] >= 0)) err(`site.json loan.${k} must be a number`);
if (Number.isFinite(L.lent) && L.lent <= 0) err('site.json: loan lent must be more than 0');
if (L.repaid > L.lent) err('site.json: loan repaid is more than lent');
if (Number.isFinite(L.due) && L.due > L.lent - L.repaid) err('site.json: loan due is more than still outstanding');
if (!site.external?.donorChoice) err('site.json: donate link is empty');
if (!site.external?.freeQuran) err("site.json: Free Qur'an link is empty");
(Array.isArray(site.jumuah) ? site.jumuah : []).forEach((j) => {
  for (const k of ['khutbah', 'iqamah'])
    if (!/^(?:1[0-2]|[1-9]):[0-5]\d\s*(AM|PM)$/i.test(j?.[k] || '')) err(`Jumu'ah ${j?.name}: ${k} must look like 12:30 PM`);
});

const iq = load('src/data/iqamah.json', { periods: [] });
const KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
if (!isObj(iq) || !Array.isArray(iq.periods)) err('iqamah.json must look like { "periods": [ ... ] }');
const periods = [...(isObj(iq) && Array.isArray(iq.periods) ? iq.periods : [])]
  .filter((p) => isObj(p) || (err('iqamah.json: every period must be an object'), false))
  .sort((a, b) => String(a.from).localeCompare(String(b.from)));
// Very broad Toronto sanity windows (>1h margin on real iqamah year-round);
// they catch 12-hour/typo entries, not legitimate fixed times.
const WINDOW = { fajr: ['02:30', '09:00'], dhuhr: ['11:00', '15:30'], asr: ['13:00', '19:59'], maghrib: ['16:00', '21:59'], isha: ['17:00', '23:59'] };
periods.forEach((p, i) => {
  const who = `iqamah period ${p.from} to ${p.to}`;
  if (!realDate(p.from) || !realDate(p.to)) err(`${who}: dates must be YYYY-MM-DD`);
  if (p.from > p.to) err(`${who}: from is after to`);
  if (i && p.from <= periods[i - 1].to) err(`${who}: overlaps the previous period`);
  KEYS.forEach((k) => { if (!TIME24.test(p[k] || '')) err(`${who}: ${k} must be 24-hour HH:MM`); });
  const t = KEYS.map((k) => p[k]);
  if (t.every((v) => TIME24.test(v || '')) && t.some((v, j) => j && v <= t[j - 1]))
    err(`${who}: times must increase Fajr < Dhuhr < Asr < Maghrib < Isha`);
  KEYS.forEach((k) => {
    if (TIME24.test(p[k] || '') && (p[k] < WINDOW[k][0] || p[k] > WINDOW[k][1]))
      err(`${who}: ${k} ${p[k]} is outside ${WINDOW[k][0]}-${WINDOW[k][1]} — 24-hour time?`);
  });
});

const h = load('src/data/headlines.json', null);
if (h !== null && !isObj(h)) err('headlines.json must be an object');
if (isObj(h)) [...KEYS, 'jumuah'].forEach((k) => {
  if (!nonEmpty(h[k]?.text) || !nonEmpty(h[k]?.source)) err(`headlines.json: ${k} needs text and source`);
  else if (h[k].text.length > 180) err(`headlines.json: ${k} is too long for the hero (${h[k].text.length} chars, max 180)`);
});

// pages.json: copy extraction, schema still growing. Unknown fields/sections
// pass untouched; only types that can break a build or escape a folder are
// checked (*Upload paths anywhere, featuredCount, tile routes, display slug).
const pages = load('src/data/pages.json', null);
if (pages !== null && !isObj(pages)) err('pages.json must be an object');
if (isObj(pages)) {
  const walk = (v, path) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
    if (!isObj(v)) return;
    for (const [k, x] of Object.entries(v)) {
      if (k.endsWith('Upload')) checkUpload(`pages.json ${path}`, k, x);
      else walk(x, `${path}.${k}`);
    }
  };
  walk(pages, 'pages');
  const fc = pages.home?.featuredCount;
  if (fc !== undefined && !(Number.isInteger(fc) && fc >= 1 && fc <= 12)) err('pages.json: home.featuredCount must be a whole number 1-12');
  (Array.isArray(pages.home?.tiles) ? pages.home.tiles : []).forEach((t, i) => {
    if (t?.route && !/^[a-z0-9][a-z0-9\/-]*$/.test(t.route)) err(`pages.json: home.tiles[${i}].route must be a page on this site`);
  });
  const ds = pages.display?.announcementSlug;
  if (ds && !SLUG.test(ds)) err('pages.json: display.announcementSlug must be an announcement web ending or blank');
}

if (errors.length) {
  console.error('Content check failed — live site NOT changed:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('Content check passed.');

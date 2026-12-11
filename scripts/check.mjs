import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const docs = join(root, 'docs');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const htmlFiles = walk(docs).filter((p) => p.endsWith('.html')).sort();
const errors = [];
let internalRefs = 0;

function checkRef(file, raw) {
  if (!raw || raw.includes("'+") || raw.includes('${') || raw.startsWith('#') || /^(https?:|mailto:|tel:|data:|javascript:)/i.test(raw)) return;
  if (raw.startsWith('/')) { errors.push(`${relative(docs,file)}: root-relative ref ${raw}`); return; }
  const clean = decodeURIComponent(raw.split('#')[0].split('?')[0]);
  if (!clean) return;
  /* Local CSS/JS and the fetched search index must carry the build's
     content-hash version, or a cache can serve stale assets under new
     HTML. The path check below ignores the query, as a server does. */
  if (/(^|\/)assets\/(css|js)\/[^/]+\.(css|js)$/.test(clean) || /(^|\/)search-index\.json$/.test(clean)) {
    if (!/\?v=[0-9a-f]{10}$/.test(raw)) errors.push(`${relative(docs,file)}: unversioned local asset ${raw}`);
  }
  internalRefs++;
  let target = normalize(join(dirname(file), clean));
  if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
  if (!existsSync(target)) errors.push(`${relative(docs,file)}: broken ref ${raw}`);
}

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const rel = relative(docs, file);
  const redirect = /http-equiv="refresh"/.test(html);
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${rel}: missing title`);
  if (!redirect && !/<meta name="description" content="[^"]+">/.test(html)) errors.push(`${rel}: missing meta description`);
  if (!/<meta name="robots" content="noindex/.test(html) && !existsSync(join(docs,'CNAME'))) {
    // Preview builds are noindex. A launch build intentionally differs; config is checked below.
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  for (const id of new Set(ids)) if (ids.filter(x => x === id).length > 1) errors.push(`${rel}: duplicate id ${id}`);
  for (const m of html.matchAll(/\s(?:href|src|data-search-index)="([^"]+)"/g)) checkRef(file, m[1]);
  for (const m of html.matchAll(/http-equiv="refresh" content="[^"]*url=([^"]+)"/g)) checkRef(file, m[1]);

  const labelFors = new Set([...html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map(m => m[1]));
  const labelRanges = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)].map(m => [m.index, m.index + m[0].length]);
  for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
    const tag = m[0];
    if (/type="(hidden|submit|button|reset)"/.test(tag) || /name="website"/.test(tag)) continue;
    const id = tag.match(/\sid="([^"]+)"/)?.[1];
    const wrapped = labelRanges.some(([a,b]) => m.index >= a && m.index < b);
    if (!wrapped && !/aria-label=/.test(tag) && !(id && labelFors.has(id))) errors.push(`${rel}: unlabelled control ${tag.slice(0,120)}`);
  }
  if (/<a\b[^>]*href="#"/.test(html)) errors.push(`${rel}: placeholder # link`);
  if (/\bTBD\b|Sunset PM|No items found|\{total\}|\$ 1\*/.test(html)) errors.push(`${rel}: placeholder/TBD text published`);
}

const config = JSON.parse(readFileSync(join(root,'src/config/site.config.json'),'utf8'));
if (!config.launch.enabled) {
  for (const file of htmlFiles) if (!/<meta name="robots" content="noindex/.test(readFileSync(file,'utf8'))) errors.push(`${relative(docs,file)}: preview page missing noindex`);
  if (!/Disallow: \//.test(readFileSync(join(docs,'robots.txt'),'utf8'))) errors.push('robots.txt: preview is not disallowed');
}

console.log(`[check] ${htmlFiles.length} HTML files, ${internalRefs} internal refs`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('[check] zero broken internal links/assets, unversioned local assets, duplicate IDs, missing titles/meta, unlabelled controls, or placeholder links');

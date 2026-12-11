import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentVersion } from '../scripts/asset-version.mjs';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});

test('content version: stable for same bytes, changes with any change', () => {
  const css = readFileSync(join(DOCS, 'assets/css/site.css'));
  assert.match(contentVersion(css), /^[0-9a-f]{10}$/);
  assert.equal(contentVersion(css), contentVersion(Buffer.from(css)));
  assert.notEqual(contentVersion(css), contentVersion(Buffer.concat([css, Buffer.from('\n')]))); // even a newline
  const flipped = Buffer.from(css); flipped[0] ^= 1;
  assert.notEqual(contentVersion(css), contentVersion(flipped));
  assert.notEqual(contentVersion('a'), contentVersion('b'));
});

test('every local CSS/JS + search index URL in docs/ carries its own content hash', () => {
  let assets = 0, indexes = 0;
  for (const file of walk(DOCS).filter((p) => p.endsWith('.html'))) {
    const html = readFileSync(file, 'utf8');
    assert.ok(!html.includes('__TIC_SEARCH_INDEX_VERSION__'), file + ': version token left in page');
    for (const [, raw] of html.matchAll(/\s(?:href|src|data-search-index)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:|data:|#)/.test(raw)) continue;
      const path = raw.split('#')[0].split('?')[0];
      const isAsset = /(^|\/)assets\/(css|js)\/[^/]+\.(css|js)$/.test(path);
      const isIndex = /(^|\/)search-index\.json$/.test(path);
      if (!isAsset && !isIndex) continue;
      const m = raw.match(/\?v=([0-9a-f]{10})$/);
      assert.ok(m, `${file}: unversioned ${raw}`);
      // The version must be the hash of the file actually served, not just present.
      assert.equal(m[1], contentVersion(readFileSync(normalize(join(dirname(file), path)))),
        `${file}: stale version on ${raw}`);
      if (isAsset) assets++; else indexes++;
    }
  }
  assert.ok(assets > 400, 'expected CSS+JS on every real page, saw ' + assets);
  assert.equal(indexes, 1); // the search form
});

test('More dropdown open state outranks its opaque base in generated CSS', () => {
  const css = readFileSync(join(DOCS, 'assets/css/site.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  // Enough cascade for this regression: every simple rule that can set
  // opacity/visibility on the panel, ranked by (ids, classes/attrs, order).
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m, order) => ({ sel: m[1].trim(), body: m[2], order }))
    .filter((r) => r.sel.includes('.nav-more__panel') && !r.sel.includes('__link') && !r.sel.includes('__phone'));
  const spec = (sel) => [(sel.match(/#/g) || []).length,
    (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length];
  const winner = (prop, open) => rules
    .filter((r) => new RegExp('(^|;)\\s*' + prop + ':').test(r.body))
    .filter((r) => open || !r.sel.includes('.is-open'))
    .sort((a, b) => spec(a.sel)[0] - spec(b.sel)[0] || spec(a.sel)[1] - spec(b.sel)[1] || a.order - b.order)
    .at(-1);
  const value = (r, prop) => r.body.match(new RegExp('(?:^|;)\\s*' + prop + ':([^;]+)'))[1].trim();
  assert.equal(value(winner('opacity', false), 'opacity'), '0');
  assert.equal(value(winner('opacity', true), 'opacity'), '1',
    'open panel must win opacity, not the opaque base');
  assert.equal(value(winner('visibility', true), 'visibility'), 'visible');
  assert.equal(value(winner('pointer-events', true), 'pointer-events'), 'auto');
});

test('nav is water, not plastic: empty centre, rim only, no solid active', () => {
  const css = readFileSync(join(DOCS, 'assets/css/site.css'), 'utf8');
  // Rejected fills: milky night sheen, pale day capsule/header, solid
  // deep-green active blocks, solid dropdown.
  for (const dead of ['rgba(247,243,234,.09)', 'rgba(255,255,255,.26),rgba(255,255,255,.08)',
    'rgba(226,242,243,.56)', 'rgba(211,236,242,.84)', '#2c623c', '#17452a',
    '--t-nav-panel:#081714', '--t-nav-glass:rgba(10,31,28,.58)']) {
    assert.ok(!css.includes(dead), 'heavy nav fill is back: ' + dead);
  }
  for (const token of ['--stars-header:', '--stars-capsule:', '--stars-more:',
    'background-image:var(--stars-capsule)', 'background-image:var(--stars-more)',
    // Day: header 14% / 50% scrolled, capsule centre 7%, active 24%,
    // dropdown 64% frost. Night blue: 22% / 72%, centre 5%, active 28%, 76%.
    'rgba(253,250,240,.14)', 'rgba(253,250,240,.50)', 'rgba(255,255,255,.07)',
    'rgba(92,171,59,.24)', 'rgba(253,250,240,.64)',
    '--t-nav-chrome:rgba(4,18,34,.22)', '--t-nav-chrome-scrolled:rgba(4,20,38,.72)',
    '--t-nav-glass:rgba(183,222,202,.05)', 'rgba(92,171,59,.28)',
    '--t-nav-panel:rgba(6,26,44,.76)', 'background-color:var(--t-nav-panel)',
    'blur(9px)', 'blur(28px)']) {
    assert.ok(css.includes(token), 'missing water-glass token ' + token);
  }
  // The bar itself must carry no backdrop filter, or it becomes a
  // backdrop root and capsule/dropdown cannot blur the page.
  const bar = css.match(/(?:^|\n)\.navbar\{([^}]*)\}/)[1];
  assert.ok(!bar.includes('backdrop-filter'), 'backdrop filter back on .navbar');
  assert.ok(css.includes('.navbar::before{'), 'header blur layer missing');
  // Dawn and dusk keep their own warm horizon, not the night one.
  assert.ok(css.includes('rgba(238,168,84,.16)'));
  assert.ok(css.includes('rgba(232,130,80,.15)'));
});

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

test('header glass matches the sky: starry dark, sunny day, no milky capsule', () => {
  const css = readFileSync(join(DOCS, 'assets/css/site.css'), 'utf8');
  // The rejected night capsule: cream base under a strong white sheen.
  assert.ok(!css.includes('rgba(247,243,234,.09)'), 'pale night capsule base is back');
  assert.ok(!css.includes('rgba(255,255,255,.26),rgba(255,255,255,.08)'), 'milky white nav sheen is back');
  for (const token of ['--stars-header:', '--stars-capsule:', '--stars-more:',
    '--t-nav-panel:#081714', 'background-image:var(--stars-capsule)',
    'background-image:var(--stars-more)', 'background-color:var(--t-nav-panel)',
    'rgba(169,214,232', 'rgba(247,220,143']) {
    assert.ok(css.includes(token), 'missing sky-glass token ' + token);
  }
  // Dawn and dusk keep their own warm horizon, not the night one.
  assert.ok(css.includes('rgba(238,168,84,.26)'));
  assert.ok(css.includes('rgba(232,130,80,.24)'));
});

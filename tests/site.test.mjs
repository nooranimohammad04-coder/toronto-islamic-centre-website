import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/assets/js/site.js', import.meta.url), 'utf8');
const window = {};
vm.runInContext(code, vm.createContext({
  window, console, setTimeout, clearTimeout,
  document: { readyState: 'loading', addEventListener: () => {} },
}));
const { searchHref } = window.TICSite._test;
const css = readFileSync(new URL('../src/assets/css/site.css', import.meta.url), 'utf8');

test('search Home "./" resolves to the site root, not /search/', () => {
  assert.equal(searchHref('../', './'), '../');
  assert.equal(searchHref('../', './about/'), '../about/');
  assert.equal(searchHref('../', 'about/'), '../about/');
  assert.equal(searchHref('..', 'about/'), '../about/'); // base without slash
  assert.equal(searchHref('../', ''), '../');
});

test('search absolute/scheme/fragment/parent URLs pass through', () => {
  for (const u of ['https://example.com/', '//cdn.example.com/x', '/prayer/',
      '#top', '../prayer/', 'mailto:office@example.com']) {
    assert.equal(searchHref('../', u), u);
  }
  assert.equal(searchHref('', 'about/'), 'about/');
  assert.equal(searchHref('', ''), '#');
});

test('print never hides below-the-fold reveal content', () => {
  const print = css.slice(css.lastIndexOf('@media print'));
  assert.match(print, /\.will-reveal\{opacity:1!important;transform:none!important\}/);
});

test('layout defect guards in source CSS', () => {
  assert.match(css, /\.detail-aside \.steps\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /\.photo-frame--wide img\{aspect-ratio:16\/9;max-height:480px\}/);
  assert.match(css, /max-height:calc\(100svh - var\(--header-h\) - 48px\);overflow-y:auto/);
  assert.match(css, /\.display-page \[data-prayer-state\]\.is-adhan-only\{display:none\}/);
  assert.match(css, /\.search-results__list\{/);
  // The 419px prayer block must come after the 479px one or it loses.
  const phone = css.lastIndexOf('@media (max-width:419px)');
  assert.ok(phone > css.indexOf('@media (max-width:479px)'));
  assert.match(css.slice(phone), /\.prayer-table\{min-width:0\}/);
  assert.match(css, /\.checkbox-grid,\.footer__grid,\.explore-tiles\{grid-template-columns:minmax\(0,1fr\)\}/);
});

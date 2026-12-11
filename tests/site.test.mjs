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
  assert.match(css, /\.search-results__list\{/);
  // The 419px prayer block must come after the 479px one or it loses.
  const phone = css.lastIndexOf('@media (max-width:419px)');
  assert.ok(phone > css.indexOf('@media (max-width:479px)'));
  assert.match(css.slice(phone), /\.prayer-table\{min-width:0\}/);
  assert.match(css, /\.checkbox-grid,\.footer__grid,\.explore-tiles\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test('approved floating glass menu and desktop scale guards', () => {
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(build, /class="top-bar"/);
  // Search and phone survive inside More.
  assert.match(build, /moreLink\(route, 'search', 'Search'\)/);
  assert.match(build, /class="nav-more__phone"/);
  const approved = css.slice(css.indexOf('Approved Dec 11'));
  assert.match(approved, /\.navbar-content::before\{[^}]*backdrop-filter:blur\(14px\)/);
  assert.match(approved, /\.nav-donate\{background:var\(--deep\);color:var\(--cream-100\)/);
  assert.match(approved, /grid-template-areas:"brand brand" "nav more"/);
  assert.match(approved, /font-size:min\(\.75rem,3\.25vw\)/);
  assert.match(approved, /\.container,\.page-hero__inner\{width:min\(1580px,100% - 48px\)\}/);
  assert.match(approved, /@media \(min-width:1600px\)/);
  // The approved screen rules must stay before print.
  assert.ok(css.indexOf('Approved Dec 11') < css.lastIndexOf('@media print'));
});

test('slim contact strip above the menu, not a dark band', () => {
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  // Strip comes before the floating navbar, details from site.json.
  assert.ok(build.indexOf('class="contact-strip"') < build.indexOf('<nav class="navbar"'));
  assert.match(build, /contact-strip__address[^>]*>.*site\.address\.full/);
  assert.match(build, /site\.phoneHref.*site\.phoneDisplay|phoneDisplay/);
  assert.match(build, /contact-strip__email" href="mailto:\$\{esc\(site\.email\)\}"/);
  assert.match(build, /contact-strip__contact" href="\$\{url\(route, 'contact'\)\}">Contact</);
  // Sky-matched day/night, gradient Contact, phone = phone + Contact.
  assert.match(css, /\.contact-strip\{[^}]*background:#aedfec/);
  assert.match(css, /html\[data-theme=night\] \.contact-strip\{background:#04101d\}/);
  assert.match(css, /\.contact-strip__contact\{[^}]*linear-gradient\(135deg,#00707a,#1f5c35\)/);
  assert.match(css, /@media \(max-width:767px\)\{\s*\.contact-strip__address\{display:none\}/);
});

test('contact strip visible at phone width and More level with links', () => {
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.match(build, /contact-strip__phone/);
  assert.match(css, /\.contact-strip\{display:block;visibility:visible/);
  assert.match(css, /\.contact-strip__phone,\.contact-strip__contact\{display:inline-flex;flex:none\}/);
  assert.doesNotMatch(css, /\.contact-strip__phone\{display:none/);
  assert.match(css, /\.nav-quick \.nav-link,\.nav-more__button\{min-height:44px\}/);
  assert.match(css, /\.navbar\.is-compact \.nav-quick \.nav-link,\s*\.navbar\.is-compact \.nav-more__button\{min-height:38px\}/);
});

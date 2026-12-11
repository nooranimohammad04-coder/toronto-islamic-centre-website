import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/assets/js/forms.js', import.meta.url), 'utf8');
const window = {};
vm.runInContext(code, vm.createContext({
  window, console, setTimeout, clearTimeout,
  document: { readyState: 'loading', addEventListener: () => {}, querySelectorAll: () => [] },
}));
const T = window.TICForms._test;
const el = (name, value, extra = {}) => ({ name, value, type: 'text',
  hasAttribute: () => false, ...extra });

test('blank endpoint is unconfigured', () => {
  assert.equal(T.isConfigured({ endpoint: '' }), false);
  assert.equal(T.isConfigured({}), false);
  assert.equal(T.isConfigured({ endpoint: 'https://example.invalid/x' }), true);
});
test('duplicate names become arrays; honeypot is separated, not a field', () => {
  const form = { elements: [
    el('areas', 'Library', { type: 'checkbox', checked: true }),
    el('areas', 'Kitchen', { type: 'checkbox', checked: true }),
    el('areas', 'Youth', { type: 'checkbox', checked: false }),
    el('Email', 'a@example.invalid', { type: 'email' }),
    el('website', ''),
    el('go', 'Send', { type: 'submit' }),
  ] };
  const p = T.buildPayload('volunteer', form, '/volunteer/', new Date('2026-12-10T00:00:00Z'));
  assert.equal(p.form, 'volunteer');
  assert.equal(p.page, '/volunteer/');
  assert.equal(p.submittedAt, '2026-12-10T00:00:00.000Z');
  assert.deepEqual([...p.fields.areas], ['Library', 'Kitchen']);
  assert.equal(p.fields.website, undefined);
  assert.equal(p.honeypot, '');
});
test('filled honeypot is carried for rejection', () => {
  const p = T.buildPayload('contact', { elements: [el('website', 'spam')] }, '/contact/');
  assert.equal(p.honeypot, 'spam');
});
test('all six form types are known', () => {
  assert.deepEqual([...T.TYPES].sort(), ['bulletin', 'contact', 'event-registration',
    'event-waitlist', 'prayer-notification', 'volunteer']);
});

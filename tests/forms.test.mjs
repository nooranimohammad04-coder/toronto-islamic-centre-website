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
test('workshop request maps onto the live contact allowlist, losing nothing', () => {
  const form = { getAttribute: (k) => (k === 'data-form-variant' ? 'workshop' : ''),
    elements: [
      el('Name', 'A Person'), el('Email', 'a@example.invalid'), el('Phone', '416-555-0100'),
      el('Organization', 'Example Group'), el('Workshop-title', 'Calligraphy'),
      el('Description', 'Hands-on basics.'), el('Audience', 'Sisters 16+'),
      el('Preferred-date-time', 'A Saturday afternoon'), el('Duration', '2 hours'),
      el('Expected-people', '30'), el('Needs', 'Tables and a screen'),
      el('Experience', 'Taught it twice'), el('website', ''),
    ] };
  const p = T.buildPayload('contact', form, '/volunteer/');
  assert.equal(p.form, 'contact');
  // Exactly the Apps Script contact allowlist — anything else is dropped server-side
  assert.deepEqual(Object.keys(p.fields).sort(), ['Email', 'Message', 'Name', 'Phone', 'Subject']);
  assert.equal(p.fields.Subject, 'Workshop request — Calligraphy');
  for (const bit of ['WORKSHOP REQUEST', 'Calligraphy', 'Example Group', 'Hands-on basics.',
    'Sisters 16+', 'A Saturday afternoon', '2 hours', 'Expected people: 30',
    'Tables and a screen', 'Taught it twice'])
    assert.ok(p.fields.Message.includes(bit), bit);
});
test('workshop Message stays under the backend 5000 cap at full maxlengths', () => {
  const max = (n) => 'x'.repeat(n);
  const f = T.workshopFields({ Name: max(120), Email: max(160), Phone: max(40),
    Organization: max(120), 'Workshop-title': max(140), Description: max(1500),
    Audience: max(200), 'Preferred-date-time': max(200), Duration: max(80),
    'Expected-people': '1000', Needs: max(700), Experience: max(700) });
  assert.ok(f.Message.length < 5000, String(f.Message.length));
});
test('volunteer page ships the choice and workshop form', () => {
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.match(build, /data-form-show="workshop-panel"/);
  assert.match(build, /data-tic-form="contact" data-form-variant="workshop"/);
  assert.match(build, /does not confirm a booking/);
});

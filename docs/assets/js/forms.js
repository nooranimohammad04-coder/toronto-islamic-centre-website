/*
 * TIC forms — honest submission only. No dependencies, no storage of
 * personal data. Contract: form[data-tic-form="volunteer|contact|bulletin|
 * prayer-notification|event-registration|event-waitlist"], a
 * [data-form-status] element inside or next to the form (aria-live in the
 * HTML), optional honeypot name="website" or [data-honeypot], optional
 * data-contact-email / data-contact-phone / data-success-message.
 * window.TIC_CONFIG.forms.endpoint blank = not connected: nothing is sent,
 * nothing is claimed, and entered fields stay exactly as typed.
 * Configured: POST JSON as text/plain (Apps Script friendly); success is
 * claimed only when the response parses to {ok:true}.
 */
(function () {
  'use strict';
  var TYPES = ['volunteer', 'contact', 'bulletin', 'prayer-notification',
    'event-registration', 'event-waitlist'];
  function config() { return ((window.TIC_CONFIG || {}).forms) || {}; }
  function isConfigured(c) { return !!(c && String(c.endpoint || '').trim()); }
  function fieldsFromEntries(entries) {
    var out = {};
    (entries || []).forEach(function (e) {
      var k = e[0], v = e[1];
      if (!k) return;
      if (Object.prototype.hasOwnProperty.call(out, k)) {
        if (!Array.isArray(out[k])) out[k] = [out[k]];
        out[k].push(v);
      } else out[k] = v;
    });
    return out;
  }
  function isHoneypot(el) {
    return el.name === 'website' || (el.hasAttribute && el.hasAttribute('data-honeypot'));
  }
  function collect(form) {
    var entries = [], honeypot = '';
    Array.prototype.forEach.call(form.elements || [], function (el) {
      if (!el.name || el.disabled) return;
      var t = String(el.type || '').toLowerCase();
      if (['submit', 'button', 'reset', 'file', 'image'].indexOf(t) >= 0) return;
      if (isHoneypot(el)) { honeypot = String(el.value || ''); return; }
      if ((t === 'checkbox' || t === 'radio') && !el.checked) return;
      if (t === 'select-multiple') {
        Array.prototype.forEach.call(el.selectedOptions || [], function (o) { entries.push([el.name, o.value]); });
      } else entries.push([el.name, String(el.value == null ? '' : el.value)]);
    });
    return { fields: fieldsFromEntries(entries), honeypot: honeypot };
  }
  /* Workshop requests ride the live contact backend on purpose: its
     allowlist (Name/Email/Phone/Subject/Message) is the only existing
     one that preserves every workshop detail and emails the centre in
     full, with reply-to set. No new form type is invented client-side,
     because the Apps Script would reject it as unknown. Input maxlengths
     in the HTML keep the labelled Message under the backend's 5000 cap. */
  function workshopFields(f) {
    function v(k) { return String(f[k] == null ? '' : f[k]).trim(); }
    var lines = [
      'WORKSHOP REQUEST (from the volunteer page)',
      '',
      'Workshop title / topic: ' + v('Workshop-title'),
      'Organization: ' + (v('Organization') || '(none given)'),
      '',
      'Description:',
      v('Description'),
      '',
      'Who it is for: ' + v('Audience'),
      'Preferred date and time: ' + v('Preferred-date-time'),
      'Duration: ' + v('Duration'),
      'Expected people: ' + v('Expected-people'),
      '',
      'Needed from the centre:',
      v('Needs'),
      '',
      'Experience / links: ' + (v('Experience') || '(none given)')
    ];
    return { Name: v('Name'), Email: v('Email'), Phone: v('Phone'),
      Subject: 'Workshop request — ' + v('Workshop-title'),
      Message: lines.join('\n') };
  }
  function buildPayload(type, form, path, now) {
    var c = collect(form);
    var variant = form.getAttribute ? form.getAttribute('data-form-variant') : '';
    return { form: type, page: path, submittedAt: (now || new Date()).toISOString(),
      honeypot: c.honeypot,
      fields: variant === 'workshop' ? workshopFields(c.fields) : c.fields };
  }
  function contactLine(form) {
    var email = form.getAttribute('data-contact-email') || config().contactEmail || '';
    var phone = form.getAttribute('data-contact-phone') || '';
    var bits = [];
    if (email) bits.push('email ' + email);
    if (phone) bits.push('call ' + phone);
    return bits.length ? ' Please ' + bits.join(' or ') + ' instead.' : '';
  }
  function statusEl(form) {
    var el = form.querySelector('[data-form-status]');
    if (!el && form.parentElement) el = form.parentElement.querySelector('[data-form-status]');
    if (!el) {
      el = document.createElement('p');
      el.setAttribute('data-form-status', ''); el.setAttribute('aria-live', 'polite');
      form.appendChild(el);
    }
    return el;
  }
  function say(form, kind, text) {
    var el = statusEl(form);
    el.textContent = text; el.hidden = false;
    el.setAttribute('data-state', kind);
    form.setAttribute('data-form-state', kind);
  }
  function submit(form, type) {
    if (form.checkValidity && !form.checkValidity()) {
      say(form, 'error', 'Please check the highlighted fields and try again. Nothing was sent.');
      if (form.reportValidity) form.reportValidity();
      return Promise.resolve(false);
    }
    var payload = buildPayload(type, form, window.location ? window.location.pathname : '');
    if (payload.honeypot) {
      say(form, 'error', 'That did not go through. Nothing was saved.' + contactLine(form));
      return Promise.resolve(false);
    }
    if (!isConfigured(config())) {
      say(form, 'unconfigured',
        'Online submission is not connected yet, so nothing was sent or saved. ' +
        'Your entries are still here.' + contactLine(form));
      return Promise.resolve(false);
    }
    var buttons = Array.prototype.slice.call(
      form.querySelectorAll('button[type="submit"],input[type="submit"],button:not([type])'));
    buttons.forEach(function (b) { b.disabled = true; });
    form.setAttribute('aria-busy', 'true');
    say(form, 'sending', 'Sending…');
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    function done() {
      if (timer) clearTimeout(timer);
      buttons.forEach(function (b) { b.disabled = false; });
      form.removeAttribute('aria-busy');
    }
    return fetch(String(config().endpoint).trim(), {
      method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined
    }).then(function (r) { return r.text(); }).then(function (text) {
      var j = null;
      try { j = JSON.parse(text); } catch (e) { /* not JSON = not success */ }
      done();
      if (j && j.ok === true) {
        say(form, 'success', form.getAttribute('data-success-message') ||
          'Thank you — we have your details.');
        form.reset();
        return true;
      }
      say(form, 'error', 'That did not go through and nothing was confirmed saved. ' +
        'Your entries are still here — please try again.' + contactLine(form));
      return false;
    }).catch(function () {
      done();
      say(form, 'error', 'That did not go through and nothing was confirmed saved. ' +
        'Your entries are still here — check your connection and try again.' + contactLine(form));
      return false;
    });
  }
  function initChoice() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-form-choice]'), function (box) {
      var buttons = Array.prototype.slice.call(box.querySelectorAll('[data-form-show]'));
      if (!buttons.length) return;
      function show(id) {
        buttons.forEach(function (b) {
          var on = b.getAttribute('data-form-show') === id;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          var panel = document.getElementById(b.getAttribute('data-form-show'));
          if (panel) panel.hidden = !on;
        });
      }
      buttons.forEach(function (b) {
        b.addEventListener('click', function () { show(b.getAttribute('data-form-show')); });
      });
      box.hidden = false;
      var wanted = window.location && window.location.hash === '#workshop'
        ? 'workshop-panel' : buttons[0].getAttribute('data-form-show');
      show(document.getElementById(wanted) ? wanted : buttons[0].getAttribute('data-form-show'));
    });
  }
  function run() {
    initChoice();
    Array.prototype.forEach.call(document.querySelectorAll('form[data-tic-form]'), function (form) {
      var type = form.getAttribute('data-tic-form');
      if (TYPES.indexOf(type) < 0) return;
      form.addEventListener('submit', function (e) { e.preventDefault(); submit(form, type); });
    });
  }
  window.TICForms = { _test: { TYPES: TYPES, isConfigured: isConfigured,
    fieldsFromEntries: fieldsFromEntries, collect: collect, buildPayload: buildPayload,
    workshopFields: workshopFields } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

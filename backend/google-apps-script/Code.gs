/**
 * Toronto Islamic Centre — free form backend (Google Apps Script template).
 * NOT connected to anything as shipped. Setup: see README.md in this folder.
 *
 * No secrets belong in this file or in the public repository. Set these in
 * Apps Script > Project Settings > Script Properties instead:
 *   SPREADSHEET_ID     (optional if this script is bound to the sheet)
 *   NOTIFICATION_EMAIL (optional; blank = no email notification)
 * The constants below stay blank on purpose.
 */
var SPREADSHEET_ID = '';
var NOTIFICATION_EMAIL = '';

var FORMS = {
  'volunteer': 'Volunteer',
  'contact': 'Contact',
  'bulletin': 'Bulletin',
  'prayer-notification': 'Prayer notification',
  'event-registration': 'Event registration',
  'event-waitlist': 'Event waitlist'
};
var MAX_BYTES = 50000;
var MAX_FIELDS = 60;
var MAX_VALUE = 5000;

function prop_(name, fallback) {
  return PropertiesService.getScriptProperties().getProperty(name) || fallback || '';
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({ ok: true, service: 'tic-forms' }); // health only, no data
}
function field_(fields, names) {
  var keys = Object.keys(fields);
  for (var i = 0; i < names.length; i++) {
    for (var j = 0; j < keys.length; j++) {
      if (keys[j].toLowerCase() === names[i]) return String(fields[keys[j]] || '').trim();
    }
  }
  return '';
}
function clean_(v) {
  var s = Array.isArray(v) ? v.join(', ') : String(v == null ? '' : v);
  s = s.slice(0, MAX_VALUE);
  // Stop spreadsheet formula injection from public form input.
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}
function validate_(type, fields) {
  var email = field_(fields, ['email', 'e-mail']);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'a valid email is required';
  if (type === 'volunteer' && !field_(fields, ['full-name', 'full name', 'name'])) return 'name is required';
  if (type === 'contact') {
    if (!field_(fields, ['name', 'full-name'])) return 'name is required';
    if (!field_(fields, ['message'])) return 'message is required';
  }
  return null;
}
function sheetFor_(type) {
  var id = prop_('SPREADSHEET_ID', SPREADSHEET_ID);
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet: bind this script to a sheet or set SPREADSHEET_ID');
  return ss.getSheetByName(FORMS[type]) || ss.insertSheet(FORMS[type]);
}
function append_(type, payload) {
  var sheet = sheetFor_(type);
  var fields = payload.fields || {};
  var base = ['Submitted at', 'Form', 'Page'];
  var headers = sheet.getLastRow() > 0
    ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
        .map(function (h) { return String(h); }).filter(function (h) { return h; })
    : [];
  if (!headers.length) headers = base.slice();
  Object.keys(fields).forEach(function (k) {
    if (headers.indexOf(k) < 0) headers.push(k);
  });
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  var row = headers.map(function (h) {
    if (h === 'Submitted at') return clean_(payload.submittedAt || new Date().toISOString());
    if (h === 'Form') return type;
    if (h === 'Page') return clean_(payload.page || '');
    return clean_(fields[h]);
  });
  sheet.appendRow(row);
}
function notify_(type, payload) {
  var to = prop_('NOTIFICATION_EMAIL', NOTIFICATION_EMAIL);
  if (!to) return;
  var lines = Object.keys(payload.fields || {}).map(function (k) {
    return k + ': ' + clean_(payload.fields[k]);
  });
  MailApp.sendEmail(to, 'TIC website — new ' + FORMS[type] + ' submission',
    lines.join('\n') + '\n\nPage: ' + clean_(payload.page || ''));
}
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_BYTES) return json_({ ok: false, error: 'invalid size' });
    var payload = JSON.parse(raw);
    var type = String(payload.form || '');
    if (!FORMS[type]) return json_({ ok: false, error: 'unknown form' });
    var fields = payload.fields || {};
    if (typeof fields !== 'object' || Array.isArray(fields) ||
        Object.keys(fields).length > MAX_FIELDS) return json_({ ok: false, error: 'invalid fields' });
    if (String(payload.honeypot || fields.website || '').trim()) {
      return json_({ ok: false, error: 'rejected' });
    }
    delete fields.website;
    var problem = validate_(type, fields);
    if (problem) return json_({ ok: false, error: problem });
    lock.waitLock(20000);
    try { append_(type, payload); } finally { lock.releaseLock(); }
    try { notify_(type, payload); } catch (err) { console.error('notification failed: ' + err); }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server error' });
  }
}

# Free form backend — Google Apps Script (template, not connected)

As shipped, **nothing is connected**: `forms.endpoint` in
`src/config/site.config.json` is blank, so the site honestly tells visitors
online submission is not connected yet and keeps their entries on screen.
This folder is the free way to connect it when the centre is ready. No
account, deployment, or spreadsheet has been created by this template.

## Setup (centre's own Google account)

1. Create a Google Sheet in the centre's account (one tab per form is created
   automatically: Volunteer, Contact, Bulletin, Prayer notification,
   Event registration, Event waitlist). Restrict sharing to the people who
   actually handle submissions — volunteer rows contain personal data.
2. In that sheet: **Extensions → Apps Script**, replace the default code with
   `Code.gs` from this folder, and save. Bound to the sheet, no spreadsheet
   ID is needed.
3. Optional, in **Project Settings → Script Properties** (never in this repo):
   - `NOTIFICATION_EMAIL` — address to email on each submission. Blank = no email.
   - `SPREADSHEET_ID` — only if the script is not bound to the sheet.
4. **Deploy → New deployment → Web app.** Execute as: the centre account.
   Who has access: **Anyone** (visitors are not signed in). Authorize when
   Google asks — the script needs the sheet, and MailApp only if notifications
   are on.
5. Copy the web app URL Google gives you into `forms.endpoint` in
   `src/config/site.config.json`, rebuild, and publish. That URL becomes
   public by design (it ships in the page), so it must never be treated as a
   secret or reused for anything private. Passwords, tokens, sheet IDs, and
   notification addresses stay out of the public repository.
6. Test every form once with obviously fake data: confirm one row lands in the
   right tab with real values, the page only then says thank you, and a blank
   required field is refused. Delete the test rows. Opening the web app URL
   in a browser should show only `{"ok":true,"service":"tic-forms"}`.

## Honest limits

- "Anyone" access means anyone who finds the endpoint can POST to it. The
  script checks form type, required basics, honeypot, and size, and blocks
  spreadsheet formula injection — that stops casual spam, not a determined
  attacker. There is no CAPTCHA and no rate limit in this template.
- Apps Script free quotas apply (daily email and execution limits); fine for a
  masjid's volume, not unlimited.
- Submissions are personal data. Keep the sheet private, limit who can open
  it, delete rows you no longer need, and do not paste rows into public tools.
- If the endpoint is ever removed, blank `forms.endpoint` again — the site
  goes back to saying so instead of faking success.

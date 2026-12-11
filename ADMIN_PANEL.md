# TIC admin panel — for boss

**Pages CMS.** Free. It saves for real.

Save is not a fake button: saving writes the change into the website's
GitHub, GitHub rebuilds the site by itself, and the change is live in
about 1–3 minutes. No code. No asking me.

## One-time setup (only you can do these clicks)

1. Go to **app.pagescms.org** and sign in with GitHub
   (your `nooranimohammad04-coder` account).
2. It asks to install its GitHub App. Choose **Only select repositories**,
   tick only **toronto-islamic-centre-website**, read the permissions
   GitHub shows, then **Install**.
3. In the repo on GitHub: **Settings → Pages → Build and deployment →
   Source: GitHub Actions**. (One switch. I can do the rest.)
4. Open the repo in Pages CMS. Done forever.

Never paste a password or token in chat. This setup needs neither.

## Every time after that

1. app.pagescms.org → Toronto Islamic Centre website.
2. Pick what you want: Programs, Events, Announcements, Khutbahs and
   videos, Iqamah times, Homepage salah headlines, Centre/contact/loan/
   Jumu'ah, or Page words and photos.
3. Type. Upload a poster or photo if you want (under 5 MB).
4. **Save.** Live in about 1–3 minutes.

## What you can edit

Programs, events, announcements, videos, iqamah, Jumu'ah, loan numbers,
donate and Free Qur'an links, about/contact/hours, volunteer words,
homepage words and the five salah headlines, photos and posters.

Iqamah is ranges, not 31 rows: "Dec 1 to Dec 15 these times, Dec 16 to
Dec 31 these times." Adhan is already automatic. The monthly PDF builds
itself from those times.

## What you cannot touch, on purpose

Logo, colours, design, page layout, code. You cannot break the look.

## Safety

- Required boxes and date/time formats are enforced in the panel.
- A second check runs before publishing: duplicate page addresses, fake
  dates, loan maths, iqamah order. If a save is bad, **the live site does
  not change** — it stays on the last good version.
- **Draft** tick = hidden from the site until you untick it.
- Every save is in GitHub history. Any change can be undone.
- Do not change a page's "web address ending" after it is published.

## Honest limits

- Programs are one long list in the panel (24 in one form), not a pretty
  card per program. It works; it is not Webflow.
- No preview before saving, no approval queue. Draft tick is the tool.
- Masjid App is **not** connected. This panel is for now. Syncing later
  only works if Masjid App gives an API or webhook — unknown today, and
  nobody should promise it until we see your Masjid App account.
- Forms (volunteer/contact) still need their free backend turned on;
  the panel edits words, not form inboxes.

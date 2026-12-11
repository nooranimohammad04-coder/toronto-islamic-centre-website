# Toronto Islamic Centre — website

Complete coded static website for the Toronto Islamic Centre (817 Yonge St,
Toronto). No website builder, no paid plan, no dependencies: a small Node
generator turns plain JSON content into finished HTML in `docs/`, and GitHub
Pages serves `docs/` for free.

**Status: preview.** Every page carries `noindex` and `robots.txt` disallows
everything until launch (one config change, below). Forms are built but not
connected — the site says so honestly instead of faking success. Prayer times
are live (calculated adhan + the centre's approved iqamah schedule); if a
source is down the page shows a loading/error state, never a stale time.

## Public repository — read this first

This repository is **public**. Anyone can read every file and the deployed
preview opens for anyone with the link. Therefore, absolutely never commit:

- passwords, API keys, tokens, private webhook URLs, or Apps Script
  deployment URLs other than the one public forms endpoint described below
  (which is public by design and must never be treated as a secret);
- personal data — form submissions, volunteer details, member lists, emails
  of individuals;
- `.env` files or credentials of any kind (`.gitignore` blocks the obvious
  names, but that is a backstop, not permission).

Secrets belong in the service that uses them (for example Apps Script
*Script Properties*), never in this repo.

## Build and preview locally

Requires Node 18 or newer. Nothing to install.

```sh
node scripts/build.mjs     # regenerate docs/ from src/
node scripts/serve.mjs     # preview at http://localhost:8080/
```

`serve.mjs` also answers under `/toronto-islamic-centre-website/`, so the
exact GitHub Pages project subpath can be checked before pushing. The build
is deterministic: it deletes and rewrites `docs/` completely, copies the CSS
and JS that exist (warning about any missing asset), and prints the page
count. **Rebuild and commit `docs/` after every content change** — GitHub
Pages serves the committed files; it does not run the generator.

## Deploy: GitHub Pages (free)

1. Push this repository to GitHub as a **public** repository named
   `toronto-islamic-centre-website`.
2. Repository **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`main`**, folder: **`/docs`**
3. Save. The site appears at
   `https://<account>.github.io/toronto-islamic-centre-website/`.

That project subpath is why every internal link and asset in the generated
HTML is **relative to the page's depth** (`../assets/css/site.css`, never
`/assets/...`). The same files work unchanged at the subpath and later at a
custom-domain root. Do not hand-edit `docs/` and do not add root-relative
links to the generator — one such link breaks the preview.

`404.html` is the one special case: GitHub Pages serves it at whatever
unknown URL was requested, where plain relative links would resolve against
that nested path. A small inline script in that file only derives the base
(`/toronto-islamic-centre-website/` when the path starts with it, otherwise
`/`) and sets a `<base>` element before any asset loads. Normal pages carry
no `<base>` and stay fully relative. If the repository is ever renamed,
update that one string in `scripts/build.mjs` (and `scripts/serve.mjs`).

Note: `robots.txt` inside a project subpath is not read by search engines
(they only read the domain root). The real preview protection is the
`noindex, nofollow` meta tag on every page. The disallow file still ships so
the custom-domain launch state is correct either way.

## Editing content

All content is JSON in `src/data/`; the generator builds a page per item.

| File | What it controls |
|---|---|
| `site.json` | Name, address, phone, email, charity number, office hours, social and external links, community-loan figures, Jumu'ah sittings, live stream |
| `programs.json` | One object per program → card + `programs/<slug>/` page. `featured: true` puts it on the home page (first three). Leave `teacher` empty rather than guessing; internal questions go in `confirmationNotes`, which is never published |
| `events.json` | Events with date/time/kind. Upcoming vs past is decided **at build time** against the Toronto date, so rebuild when an event passes or a new one is added. `formEnabled: true` on a future event renders the registration form; full events (registered ≥ capacity, or a "full" status) render the waitlist; past events say registration closed |
| `announcements.json` | Pinned first, then newest. `showOnHomepage` puts an item in the home strip; `ctaPath` is a route without a leading slash, e.g. `programs/weekend-school` |
| `videos.json` | Khutbahs/videos with YouTube links. `snapshotDate` labels the list honestly as a snapshot, not a live feed |
| `redirects.json` | `{ "from": "donate", "to": "donations" }` — no leading slashes, `""` means home. A stub is skipped if a real page exists at that route |

Rules that keep the site honest: never invent fees, teachers, dates or
events; empty fields are simply omitted from the page. Loan figures in
`site.json` (`lent`, `repaid`, `due`, `dueMonth`, `asOf`) should be updated
monthly by whoever owns the numbers — percentages and the progress bar are
computed, never typed.

Config lives in `src/config/site.config.json` and is injected into every page
as `window.TIC_CONFIG`: launch state, the forms endpoint/contact email, and
the public prayer API URLs.

### Photos (drop-in, later)

The design is complete without imagery — no stock, no AI images, no
hotlinked thumbnails. When the centre supplies real photos, put them in
`src/assets/images/` (the build copies that folder to `docs/assets/images/`),
then reference them from the generator with the relative `fileUrl()` helper,
real `alt` text, and the `photo-slot` class. Keep files reasonably sized
(about 1600px wide, WebP or JPEG) and only use photos the centre has the
right to publish.

## Forms (free Apps Script backend, not yet connected)

Volunteer, contact, bulletin (home + footer), prayer notification, event
registration and waitlist forms are all built with labels, fieldsets,
honeypot and inline status. While `forms.endpoint` in
`src/config/site.config.json` is blank, submitting sends nothing and the
visitor is told online submission is not connected yet, with the office
email and phone. Success is only ever claimed when the backend answers
`{ "ok": true }`.

To connect, follow `backend/google-apps-script/README.md`. Summary: create a
Google Sheet in the centre's own account, paste `Code.gs` into its Apps
Script, keep any notification address in Script Properties (never in this
repo), deploy as a web app ("Anyone" access), put the resulting URL in
`forms.endpoint`, rebuild, and test every form once with fake data before
deleting the test rows. That endpoint URL ships in the public page, so it is
public by design — the sheet behind it must stay private and tightly shared,
because volunteer rows contain personal data.

## Custom domain and launch checklist

When the centre approves going live on `torontoislamiccentre.com`:

1. **Content check:** real current announcements and upcoming events; loan
   figures current; this month's iqamah schedule approved in the prayer app
   (assign a monthly owner — an unapproved schedule is what made the old
   site stale); every TBD below either supplied or deliberately left out.
2. **Forms:** backend connected and test-submitted, or a deliberate decision
   to launch with the honest "not connected" message.
3. **Donations:** open the DonorChoice link in a real browser and confirm the
   centre's campaigns render. No campaign-specific or e-Transfer/PayPal
   details are published until the centre supplies and verifies them.
4. **The one indexing change:** set `"launch": { "enabled": true, ... }` in
   `src/config/site.config.json` and rebuild. That single change removes
   `noindex`, adds canonical URLs, and makes `robots.txt` allow crawling and
   point at `sitemap.xml`.
5. **Domain:** repository **Settings → Pages → Custom domain** → enter the
   domain, then set the DNS records GitHub shows (apex `A`/`AAAA` records, or
   `ALIAS`/`ANAME` if the DNS host supports it; `www` as a `CNAME` to
   `<account>.github.io`). Wait for the DNS check to pass, then enable
   **Enforce HTTPS**. GitHub writes a `CNAME` file into `docs/` — the generator preserves
   that file across rebuilds.
6. Remove whatever still serves the old site/sitemap at the domain so the
   new `robots.txt` and `sitemap.xml` are the ones search engines see, then
   submit the sitemap in Google Search Console.
7. Click through the live site once: prayer times today, every program card
   to its own page, forms, display page, and a deliberately wrong URL (the
   404 should be styled with working links).

## Still to confirm with the centre (TBDs)

None of these are invented on the site; the affected fields are omitted or
worded honestly until supplied:

- Program fees (none published anywhere) and the missing teachers/details
  noted in each program's `confirmationNotes`; Arabic Intensive day
  (Mondays vs the old nav's Tuesdays); whether Tafsir Halaqa and the morning
  Hifz Program are separate programs or duplicates; whether "Introduction to
  Seeking Knowledge" is real (currently redirected, no page).
- Name spellings: Shaykh Kamil **Ahmad**; Ustadh Muhammad Al-Shafei.
- Jumu'ah times confirmed with the imam; monthly iqamah approval owner.
- Donation details beyond DonorChoice/in person/cheque (e-Transfer email,
  PayPal link) and which DonorChoice campaigns should be featured.
- Exact free Qur'an offer terms (the page currently just links to the order
  page without promising shipping terms).
- Board names/roles and audited statements for the About page (it currently
  says statements will be published when supplied).
- A real live-stream source, upcoming events, current announcements, real
  photos, and the centre's actual logo (the favicon is a simple generated
  geometric mark, not the logo).
- Forms backend account/owner, and the police-check follow-up process for
  volunteers working with children.

## Layout of this repository

```
scripts/build.mjs        generator (templates + routes; no dependencies)
scripts/serve.mjs        local preview server, subpath-aware
src/data/                JSON content
src/config/              site.config.json (launch, forms, prayer)
src/assets/css|js/       stylesheet and client JS (prayer, hero sky, nav…)
backend/                 optional free Apps Script form backend template
tests/                   node tests for prayer/forms logic
docs/                    GENERATED site — committed, served by GitHub Pages
```

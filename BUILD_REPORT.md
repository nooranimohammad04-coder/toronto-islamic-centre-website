# Build report — Toronto Islamic Centre coded website

Date: 10 December 2026 (America/Toronto)
Status: v1 was deployed and REJECTED by the user Dec 10, 2026 as worse than the original. Full visual redesign (below) is built locally, uncommitted, NOT pushed; parent pushes and does real-browser QA. Not visitor-ready until that QA passes side-by-side with the original.

## Architecture

- Dependency-free Node.js generator (`scripts/build.mjs`); no npm install and no paid service.
- Maintainable JSON in `src/data/`, CSS/JS in `src/assets/`, configuration in `src/config/site.config.json`, generated site committed under `docs/`.
- Relative internal links/assets throughout normal pages, verified under `/toronto-islamic-centre-website/` and designed for a later custom-domain root. The 404 page derives its base because GitHub Pages serves it at unknown nested URLs.
- Preview default: `noindex,nofollow` on every page and a disallowing `robots.txt`. Official launch is one config change: set `launch.enabled` to `true`, rebuild, and follow the README domain checklist.
- v1 had no imagery and was rejected for it. Redesign uses the centre's own logos/photos and real YouTube thumbnails (see redesign section).

## Routes built

**48 real pages + 404 + 20 redirect stubs = 69 HTML files.**

- Core (15): `/`, `/programs/`, `/events/`, `/volunteer/`, `/donations/`, `/prayer/`, `/display/`, `/announcements/`, `/community-loan/`, `/order-free-quran/`, `/about/`, `/contact/`, `/live-stream/`, `/khutbahs/`, `/search/`
- Program details (24): weekend-school, quran-class-sisters-7, deen-intensive, tafsir-of-the-short-surahs, seerah-of-the-prophet, arabic-for-adults, islamic-heritage-lessons, new-muslim-foundations, street-dawah-for-brothers, quran-hifz-and-tajweed, sisters-quran-intermediate, quran-tafsir-for-sisters-18, quran-tafsir-and-islamic-history, hearts-that-build-ummah, tic-muay-thai, youth-night, sisters-circle, tafsir-halaqa, quran-circle, hifz-program, nikah-and-marriage, janazah, zakat-clinic, family-counselling
- Event details (2 real past events): how-did-the-quran-reach-us, open-house-masjid-tour
- Announcement details (3): weekend-school-registration-2026-27, jumuah-two-jamaahs, volunteers-needed
- Khutbah/video details (4): hearts-that-build-ummah-02, surah-saba-10-13-qari-hassan, surah-saba-1-7-qari-hassan, ramadan-khatmah-al-hujurat
- Utility: `/404.html`, `/robots.txt`, `/sitemap.xml`, `/search-index.json`, `/favicon.svg`
- Redirects (20): donate, about-us, in-masjid-display, corrected Tafsir spelling, unsourced Introduction to Seeking Knowledge to Tafsir of the Short Surahs, and 15 dead WordPress routes to Home.

Omissions reconciled: Introduction to Seeking Knowledge is not published as a program because its reality/details were unsourced. The old draft Social Feeds page is not a public route; sourced videos appear on Home, Live Stream, and Khutbahs. Password utility has no static-site need. Duha is omitted because no offset was confirmed. No board names, statements, fees, future events, payment addresses, livestream embed, map embed, or fake QR were invented.

## Design and behaviour

- Signature homepage: calm real-time day/night sky, sun/moon on the real prayer-data arc, static stars at night, frosted prayer card as focal point, announcements, live prayer table, featured programs, community loan, honest recent events, dated video snapshot, bulletin.
- Premium system: green/cream tokens, IBM Plex Sans/Newsreader/Noto Naskh Arabic/Amiri Quran, restraint, whitespace, hairlines, flat cards, one floating shadow, colour-only hover, 75ms press feedback, tiny nav/prayer-card glass and one Donate sheen, reduced-motion support.
- Inner pages use consistent heroes, breadcrumbs, cards, facts, tables, and useful empty/error states. Mobile navigation, 44px targets, visible focus, labels, and responsive tables/forms are included.
- Prayer data is live client-side from the public adhan and iqamah APIs, with loading, unpublished, adhan-only, unavailable, and invalid states. Stale times are never presented as today. Fajr 6:07 AM and Isha 6:07 PM are valid; validation uses strict timestamps/order and AM/PM, not matching digits. Missing Maghrib renders `—`.

## Forms and backend

Volunteer, Contact, bulletin, prayer-notification, event-registration, and event-waitlist interfaces are implemented. Past events correctly show registration closed; temporary future/full fixtures verified that registration and waitlist forms render when data enables them.

GitHub Pages has no backend and `forms.endpoint` is blank, so the site honestly says online submission is not connected yet, sends/saves nothing, preserves entered data, and offers the office contact route. `backend/google-apps-script/` contains a free Apps Script-to-Google-Sheets template with optional notifications, no secrets or deployment URL. It must be authorized/deployed by the centre and its public endpoint added to config before forms can succeed. Old Make/Webflow webhooks were not reused.

## Tests run

- Clean output rebuild: `rm -rf docs && node scripts/build.mjs` — 48 pages + 404 + 20 redirects.
- `node --test tests/*.test.mjs` — **11/11 pass**: valid AM/PM matching digits, out-of-order/wrong AM-PM, missing Maghrib, unpublished/stale iqamah, both sources down, monthly rows, time parsing, unconfigured forms, arrays/honeypot/form types.
- Syntax checks: all generator/serve/check, client JS, and test files; Apps Script also syntax-checked during its build stream.
- `node scripts/check.mjs` — **69 HTML files, 2,964 internal refs; zero broken internal links/assets, root-relative normal refs, duplicate IDs, missing titles/meta descriptions, unlabelled controls, placeholder `#` links, or published TBD/placeholder text**. Preview noindex/robots also checked.
- Local HTTP smoke test under `/toronto-islamic-centre-website/`: Home, Programs, a program detail, event detail, Volunteer, Donations, Prayer, Display, Announcements, Loan, Free Qur'an, About, Contact, Live Stream, Khutbahs, Search, CSS, prayer JS, search index, robots, and sitemap returned 200; nested unknown URL returned the 404 page.
- Temporary future/full event fixture: registration and waitlist forms rendered and the full site checker still passed.
- Secret scan: no Make webhooks, Apps Script deployment URLs/IDs, GitHub/API tokens, private keys, passwords, or personal data. External URLs are public fonts/prayer APIs, centre socials/videos, DonorChoice base embed, Free Qur'an Shopify, and official site/schema references.

## Visual QA limitation

A genuine screenshot pass was attempted with the installed Chromium at desktop/mobile sizes, but Chromium would not start in this environment (`Hatch WebGL domain policy is required for browser startup`), and no Playwright/Selenium/Firefox/WeasyPrint renderer is installed. Therefore desktop/mobile screenshots could not be visually inspected here and pixel polish is not claimed as seen. Code-level QA did fix missing Google Font loading, empty live-data gaps, intermediate-width navigation crowding, display-table proportions, and mobile announcement stacking. The deployed preview should receive one quick real-browser look before presenting it to the manager.

## Remaining blockers / centre confirmations

- Push and GitHub Pages enablement are the parent agent's next step.
- Forms need centre authorization/deployment of the Apps Script backend and endpoint configuration.
- Iqamah Railway response shape remains unverified; parser accepts documented/obvious aliases and fails honestly, but confirm against the live app before official launch. A monthly iqamah owner is still required.
- DonorChoice base destination is sourced, but campaign contents/checkout were not verified; unverified campaign 2652, e-Transfer, and PayPal details are omitted.
- Centre must confirm program fees/teachers/details and conflicts recorded in data `confirmationNotes`, current announcements/events, loan figures/as-of date, board/statements, livestream embed, Free Qur'an offer terms, photos, and official domain launch.
- Upcoming/past event grouping is decided at build time; rebuild when content or dates change.

## Redesign — Dec 10, 2026 (after rejection)

Benchmark: `masjid-100-benchmark-2026-12-10.md` (100 masjids, ~40% liquid glass).
Restored original identity/density first, then glass: dark utility bar with live
next-prayer + loading text, cream header with the real multicolour logo (glass on
scroll), visible hamburger morphing to X, short static mobile glass sheet
(7 large centred links, expandable program groups, lime Donate/outline Volunteer),
centred compact deep-green real-time sky hero (sun/moon always clamped visible,
lattice, stars), compact glass next-prayer strip, solid cream prayer panel
overlapping -40px with Jumu'ah band and "Fajr tomorrow" label, glass announcement
carousel, real masjid photo + Pray/Visit/Learn/Give tiles, media cards everywhere,
dramatic loan block (correct $3.9M/$1.9M/$2.0M/$500k, 48.7%), bulletin once on home,
eight-point lattice footer with white logo and lime social chips, sticky mobile
Prayer/Donate/Directions glass bar (not on display/forms).

40% glass: scrolled header, mega-menu, mobile sheet, hero strip, announcement
slide, filter bar, caption/date/play chips, loan inner, breadcrumb chip, sticky
bar, display panels, social chips. Solid: prayer tables, cards, forms, body copy.
Exact benchmark tokens; opaque fallbacks for no-backdrop-filter and
prefers-reduced-transparency; reduced-motion static. Contrast computed >=4.5:1
(brand-hover adjusted to #4e9430; mega-menu links deep, not mid).

QA defects fixed: blank menu button, long mobile menu, numbered breadcrumbs,
display dark-on-dark + fullscreen overlap, blank prayer loading (skeletons +
text), duplicated Adhan, date wrap, tomorrow label, iqamah note once per region,
monthly table renders 31 adhan rows when iqamah unpublished, visible moon/sun,
weak eyebrows, underlined buttons, cramped loan progress, duplicated bulletin,
blank videos, sparse About, unmarked required fields, 48px inputs, redundant
Zakat glance (label==days dropped).

Assets: preview hotlinks to the centre's current Webflow CDN (colour/white logos,
logo-no-text mark/favicon, masjid.avif, volunteers webp, Free Qur'an jpg, display
QR) and i.ytimg.com thumbnails for the 4 sourced videos — re-host before official
launch if needed. Real program posters are now in: exact URLs captured from the
original /programs live in `src/data/programs.json` / `events.json` (`poster`),
preview-hotlinked from the centre's current Webflow CDN (site
`6aa30d4838a774328d47e655`) — re-host before official launch. 15 of 24 programs
plus the "How did the Qur'an reach us?" event use their real poster on homepage
cards, the programs/events index, and detail heroes: landscape 16/10 frame
(16/9 detail), poster contained with no crop, the same image blurred behind as
colour-matched side fill, glass date chip on the event card, alt text,
aspect-ratio reserved (no CLS), lazy loading except homepage featured cards and
detail heroes. Mapping checked against the rebuild spec §3.2 card table (Seerah
`_8` → seerah-of-the-prophet; heritage `_17` → islamic-heritage-lessons; New
Muslim `_19` → new-muslim-foundations; Arabic Intensive `_21` →
arabic-for-adults; Hifz/Tilawa `_4` → sisters-quran-intermediate; Qur'an &
Tafsir `_6` → quran-tafsir-for-sisters-18). One note: the captured Qur'an Class
(Sisters 7+) file is `…_1.png`, where the spec's truncated table read `…_11.png`
— the captured exact URL is used; eyeball it in real-browser QA. The 9 programs
with no poster (youth-night, sisters-circle, tafsir-halaqa, quran-circle,
hifz-program, nikah-and-marriage, janazah, zakat-clinic, family-counselling) and
the Open House event keep the designed branded artwork (deep-green/teal
gradient, lattice, real logo mark, Arabic word, serif name, day, lime pill).

Verification: clean rebuild 48+404+20; npm test 11/11; checker 69 HTML, 3,703
internal refs, zero broken/duplicate/missing/unlabelled; secret scan clean.
No screenshots possible in VM (Chromium broken) — pixel polish NOT claimed.
Risks for real-browser QA: real poster legibility/blurred fill and CDN load
weight, the Qur'an Class `_1.png` vs spec `_11.png` note above, longest branded
program name in 16/10 frame, fieldset
legend rendering, sticky filter offset, glass blur cost on mid Android, hero disc
position vs headline, logo aspect at 220x48.

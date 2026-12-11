# Build report — Toronto Islamic Centre coded website

Date: 10 December 2026 (America/Toronto)
Status: complete local preview, ready for the parent agent to push to the public GitHub repository and enable GitHub Pages from `main` / `docs`. Nothing in this build was pushed, deployed, or connected to the old/live Webflow site.

## Architecture

- Dependency-free Node.js generator (`scripts/build.mjs`); no npm install and no paid service.
- Maintainable JSON in `src/data/`, CSS/JS in `src/assets/`, configuration in `src/config/site.config.json`, generated site committed under `docs/`.
- Relative internal links/assets throughout normal pages, verified under `/toronto-islamic-centre-website/` and designed for a later custom-domain root. The 404 page derives its base because GitHub Pages serves it at unknown nested URLs.
- Preview default: `noindex,nofollow` on every page and a disallowing `robots.txt`. Official launch is one config change: set `launch.enabled` to `true`, rebuild, and follow the README domain checklist.
- No fake imagery, stock faces, AI people, or hotlinked thumbnails. The design is complete without photos; README explains later centre-photo drop-in.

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

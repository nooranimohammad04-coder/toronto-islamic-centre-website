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

## Visual QA fix pass — Dec 10, 2026, evening (after commit 55a5d78)

- Qur'an Class (Sisters 7+) poster corrected to the directly verified
  `6ae8f30cd25399355878115b_11.png` (the captured `…_1.png` was wrong/broken).
- Hero disc: smaller (48/38px), dimmer glow, higher arc (30%→8%), and a
  measured clear zone around the Basmala/headline — it lifts into empty sky or
  steps to the nearer side lane, still on the real prayer-progress arc.
- Lattice: true eight-point stars on a 144px tile at half opacity, no
  connector grid, and only in the hero and footer. Removed from deep sections,
  detail aside, Jumu'ah band, announcements, branded cards, page heroes, display.
- Footer social icons: CSS `fill:currentColor` was overriding `fill="none"` and
  making blobs; proper Instagram/YouTube/TikTok glyphs now render in lime.
- Sticky mobile bar: smaller, hides on scroll down, returns on scroll up,
  with body/scroll padding so nothing is covered.
- Posters: foreground always contained with visible edges (8px inset, shadow)
  over a darker, more blurred fill. The old edge-to-edge contain blended into
  the cropped blurred copy behind it, which read as a vertical crop.
- Event date chip smaller in the corner over the blurred fill; announcements
  bottom padding cut; Shorts contained with blurred sides (cards and detail).
- Visitor-visible editorial copy removed ("also listed in the navigation",
  snapshot/not-a-live-feed, landscape meta); "Videos from the centre" instead
  of an unverifiable "latest".
- Display: one next-prayer line with separators ("Next: Fajr tomorrow · Adhan
  … · in …"), no duplicated date/countdown/as-of inside the table.
- Interior heroes vary by section tone and are shorter; volunteer/contact/
  search heroes are compact. Branded artwork no longer repeats the card title.
  Phone number added to the mobile menu.

Verification: rebuild 48+404+20; npm test 11/11; checker 69 HTML, 3,702
internal refs, zero broken/duplicate/missing/unlabelled; secret scan clean.
Still no VM screenshots — real-browser QA must confirm pixel polish.

## Whole-site day/night (user clarification, Dec 10, 2026)

Not just the hero: the entire site follows real Toronto sun. Night is dark
everywhere with static starfields (faint behind prose, denser in heroes,
announcements, loan, display, footer); day is bright sunny cream/sky with a
pale-blue hero, ink text and no stars; dawn/dusk are dark-based with warm
amber/ember horizons and fainter stars.

- Decision: inline head script (before any stylesheet, no FOUC) runs a
  NOAA-style solar calculation for 43.6663/-79.3857, DST-aware, and sets
  html[data-theme=night|dawn|day|dusk] + color-scheme. Phases: night
  <sunrise-45m or >=sunset+45m; dawn sunrise-45m..+60m; day
  sunrise+60m..sunset-60m; dusk sunset-60m..+45m. When live adhan data
  arrives, tic-theme.js refines from real sunrise/Maghrib and re-checks
  every minute, so open pages flip at sunset; stale/down keeps solar.
- QA override: ?theme=night|dawn|day|dusk (valid values only, stays).
- Dark cards/forms/tables/menus/glass at night; light by day; logo switches
  colour (day) / white (dark); posters and photos unchanged. Computed text
  contrast >=4.5:1 in all themes (tightest: dawn hero lead over amber glow,
  4.56:1). Display page stays deep green by day (white logo). Print stays
  black-on-white. No manual toggle; automatic only.

Verification: rebuild 48+404+20; npm test 18/18 (7 new theme tests: exact
boundaries, Toronto Dec/Jun solar, midnight anchoring, inline-before-CSS,
override, adhan refinement); checker 69 HTML, 3,751 internal refs, zero
broken/duplicate/missing/unlabelled; secret scan clean. Real-browser QA
still needed: night live, day via ?theme=day, star repetition, dawn glow.

## Final polish pass — Dec 10, 2026 (after commit 1538233, QA: clearly beats original on mobile)

Remaining QA defects only; no redesign.

- Sun/moon: whole disc always inside the hero with 14px edge padding (the old
  centre clamp clipped a 48px disc and let glow bleed off phone edges). The
  actual rendered Basmala/headline/lead text lines are measured (an h1 box is
  full width on a phone; its centred lines are not), the prayer strip counts
  as an obstacle, and if the real arc point is within 10px of any line the
  nearest clear point in the sky is used. Re-measured after webfonts land and
  on resize, so it holds at all phases/times and ?theme= overrides. A little
  more sky above the hero text (64/56px top padding).
- Day interior heroes are daylight, not dark teal: pale-blue-to-cream sky
  tinted per section tone (teal / leaf / blue), sun glow, ink H1, deep-green
  eyebrow, light glass breadcrumbs. Computed worst case (tone 3 sky): ink
  10.80:1, eyebrow 6.59:1, lead 7.60:1, breadcrumb link 9.68:1. Night, dawn
  and dusk heroes stay dark with stars; announcements/loan/footer/display
  stay deep green identity blocks.
- Night logo: assets do include a standalone mark (Logo-No-Text, already used
  on branded cards), so dark headers use the real colour mark with a cream
  wordmark instead of the white mono lockup. The colour lockup's own wordmark
  is dark, so it still cannot go on dark. Footer/display keep the official
  white lockup. Real-browser QA should confirm the mark's own legibility on
  the dark header (no VM screenshots).
- Stars: hero starfield masked to ~10% behind the Basmala/headline/lead, full
  at edges/corners; stars smaller (max 2px) and dimmer, dense tiles softened.
- Dark forms: radios/checkboxes drawn explicitly — empty ring/box unselected,
  lime only when checked (ink tick), so nothing looks pre-selected.
- Sticky bar ships hidden and stays hidden until the hero is scrolled past
  (no covered fold, no third Donate on the first screen); past the hero it
  still hides on scroll down and returns on scroll up. Deep-link/restored
  scroll past the hero shows it. Without JS it stays hidden; nav is unaffected.
- Interior heroes shorter again (38/34px desktop, 28/26 mobile; compact form
  pages 26/24 and 20/20; tighter breadcrumb/eyebrow/lead spacing) with a
  per-section accent on the eyebrow rule, on top of the existing tone gradients.

Verification: rebuild 48+404+20; npm test 18/18; checker 69 HTML, 3,751
internal refs, zero broken/duplicate/missing/unlabelled; JS syntax clean;
secret scan clean (only prose mentions of webhooks). Still no VM screenshots —
real-browser QA must confirm disc position at dusk/night on a phone, dark
header mark legibility, and day interior heroes. Desktop still untested.

## Cache busting — Dec 10, 2026 (after commit 550d530)

Real-browser re-QA saw new HTML (night logo) with old CSS/JS on most
routes — plain `site.css`/`site.js` URLs, so caches served stale assets.
The polish code itself re-checked clean (below); the failure was cache.

- Every local CSS/JS URL now carries `?v=<10-hex sha256 of its contents>`
  (scripts/asset-version.mjs), computed at build time from the source
  files. Changed asset = new URL, unchanged = same URL, automatically on
  every deploy. The fetched search index too: the search page carries a
  token the build swaps for the finished index's own hash (and fails if
  the token is missing). The inline theme core ships in the HTML, so it
  needs no version. Missing assets now fail the build instead of warning.
- Checker ignores the query for the path check (as a server does), also
  checks `data-search-index`, and fails any unversioned local CSS/JS or
  search index. New tests/assets.test.mjs: hash stable for same bytes and
  changed by even a newline; every such URL in docs/ versioned with the
  hash of the file actually served, no token left behind. Scratch-copy
  probe confirmed a CSS edit changes only the CSS URL.
- Night lockup hardened (the stacked look was stale CSS, but the sizes
  were loose): explicit one-row nowrap flex, fixed-size mark (40px, 34px
  tight desktop/mobile, 32px under 480px), wordmark one line always
  (15px under 480px), so mark + gap + wordmark + toggle fit 360px and
  the night header is the same height as day.
- Polish re-verified: dusk/night disc edge-padded 14px inside the hero
  and measured clear of text lines; CTAs added as an obstacle, and the
  post-prayer-data placement is now instant (a 2s glide from the
  pre-data spot could cross the headline). Sticky bar ships hidden,
  stays hidden until the hero is past, then hides on scroll down /
  returns on scroll up. Dark radios/checkboxes: appearance none, empty
  ring/box, lime only checked; specificity checked against the base
  field-input rules. No other real bug found.

Verification: rebuild 48+404+20; npm test 20/20 (2 new asset tests);
checker 69 HTML, 3,752 internal refs, zero broken/unversioned/duplicate/
missing/unlabelled; secret scan clean. Note: HTML itself can still be
cached briefly by GitHub Pages/browsers, but new HTML can never again
pair with stale CSS/JS. Real-browser re-QA after deploy should now see
the polish; desktop still untested.

## Logo correction — Dec 10, 2026 (user's call)

The user loves the official stacked lockup (maple/star mark left,
Toronto / Islamic / Centre on three lines), not the custom one-line
night wordmark added in the polish pass.

- Day / default header: official colour stacked lockup
  (`logo-horizontal-colorful.svg`), enlarged so the three lines read
  intentionally instead of cramped: 52px tall desktop, 46px in the
  tight 992–1150px nav, 48px mobile.
- Night / dawn / dusk header: custom colour-mark + one-line cream
  wordmark removed entirely; the same official lockup all-white
  (`logo-horizontal-white.svg`) instead. Footer/display were already white.
- One shared `.brand__logo` box, so both themes have identical dimensions
  and the logo always sits inside `--header-h` (72px desktop, 64px
  mobile) — header height cannot change with theme. Max widths
  200/170/180px keep the tight desktop nav and a 360px phone
  (logo + 44px toggle inside 16px gutters) uncrowded.
- Dead custom-lockup CSS/markup deleted (`.brand__logo--dark`,
  `.brand__mark*`, `.brand__text`); the standalone mark asset stays where
  it is really used (favicon, branded program artwork).

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML, 3,752
internal refs, zero broken/unversioned/duplicate/missing/unlabelled;
secret scan clean; zero references to the removed lockup classes in
src/scripts/docs. No VM screenshots — real-browser QA should confirm the
stacked lines' legibility at 48px on a phone and the white lockup at
night. Desktop still untested.

## Top buttons, short homepage, logo watermark — Dec 10, 2026 (user's call)

User loves the look but not the endless single page: buttons at the top on
the same level as the logo, clean, ~40% liquid glass, premium animation;
and the large faint eight-point-star background shape replaced with the
TIC logo shape (not the shiny night stars).

### Header buttons, same row as the logo, site-wide
- One liquid-glass capsule: sheen, hairline border, inset highlight,
  soft shadow; Donate solid lime inside it; glass menu circle.
- Sliding liquid indicator: one glass blob (tic-nav.js) glides between
  the visible buttons on hover/focus with a slight overshoot, rests on
  the current section, hidden when no button is current (home/about).
  It lives on the navbar, not the capsule, so desktop mega-menu panels
  keep their containing block. CSS active pill is the no-JS fallback;
  reduced motion kills the slide; press scale .96.
- Active state is now real (it never was set before): route-derived
  is-current + aria-current, detail pages light their section, in the
  capsule, phone capsule and menu sheet.
- Desktop: Prayer, Programs, Events, Announcements, Volunteer,
  Free Qur'an (shortened from Order Free Qur'an so 992px stays clean),
  Donate; mega menus unchanged.
- Phone (360-443px): logo + Prayer / Programs / Donate capsule + glass
  menu in one row (Events joins at 680px+). 44px targets, 13.5px
  semibold labels. Buttons never shrink or wrap; the logo box gives
  first (flex shrink + object-fit contain), so 360px cannot overflow
  and 443px keeps the full 48px stacked lockup. Header gutters 10px
  on mobile only.
- Bottom sticky bar removed: the sticky top capsule is always there,
  a second Prayer/Donate bar was clutter covering content.

### Homepage before / after
Before (9 blocks): hero, prayer table, announcements carousel, welcome
photo + intent tiles, 3 full program cards, full loan block (4 stats),
events cards, 3 video cards, bulletin section.
After (5): sky hero + next prayer (mobile hero no longer forced to
78svh), today's prayer table + Jumu'ah, Programs this season as 3
compact real-poster rows + All programs button, compact community-loan
strip (percent, progress, due, Donate / How the loan works), Explore
(visit photo strip + Events, Announcements, Khutbahs & videos,
Volunteer, Free Qur'an, About tiles). Bulletin form now in the footer.
Estimated mobile main length roughly half or less; nothing removed from
the site — announcements, events, videos and full loan figures stay on
their own pages, reachable from top buttons, menu, tiles and footer.
Programs index not gutted.

### Logo watermark instead of the star lattice
- The eight-point-star data-URIs are deleted. Hero and footer (the only
  places it was used; branded artwork already carried the real mark)
  now repeat the official TIC mark only, no text, 152px tile, flattened
  to one colour by filter (cream at 7% hero / 5% footer on dark, ink at
  6% in the day hero), width set and height auto so it is never
  distorted. Hero watermark is masked down behind the headline.
- Shiny night stars untouched, exactly as asked.

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML, 3,836
internal refs, zero broken/unversioned/duplicate/missing/unlabelled;
JS syntax clean; secret scan clean; no sticky bar or lattice references
in output. No VM screenshots — real-browser QA must confirm: 360px and
443px header fit and logo legibility, indicator slide and resting
position, watermark strength (solid silhouette at 5-7% may read
stronger than the old thin stroke), day hero ink mark, homepage length,
and desktop capsule/mega-menu (desktop still untested).

## Exact top bar + QA fixes — Dec 10, 2026 (after c77a65e)

QA: homepage half the scroll works, capsule works, but header cramped
(tiny stacked logo), footer watermark camouflage, menu duplicated the
capsule, Donate three times on the first screen. User then gave the exact
spec, superseding the capsule choices: Prayer, Donate, Free Qur'an,
Programs and Events in the top bar, About / Announcements / Volunteer in
one dropdown category.

- One bar everywhere, no hamburger, no mega-menus: the five named buttons
  in the liquid-glass capsule at logo level (that order, Donate solid
  lime, sliding liquid indicator now inside the capsule so it scrolls
  and clips with its buttons), plus More, fixed at the right. More is a
  glass dropdown: About, Announcements, Volunteer large first, then
  Contact, Khutbahs and videos, Live stream, Search and the phone, so
  nothing is lost. Touch/click everywhere, hover only where hover is
  real, aria-expanded/haspopup/controls, chevron turns, springy open,
  closes on outside tap, Escape (focus back), link click, focus leaving
  or scrolling well away. Active states in capsule, on More itself when
  a More page is current, and in the panel; detail pages light their
  section.
- Phone 360-443px: logo first and never tiny — 58px stacked lockup in a
  68px header (was 48px and shrinking), More always visible, and the
  capsule between them scrolls sideways with snap, a fade edge and an
  end spacer so the fade never eats Events. No named button hidden at
  any width, page cannot overflow, current button scrolled into view on
  load without scrolling the page. Honest cost: on a phone only the
  first buttons are in view at rest; the rest are one swipe inside the
  capsule, which the fade signals.
- Watermark: ONE large faint TIC mark, never tiled. Hero right edge,
  clamp(380px,58vw,600px), 4.5% dark / 3.5% day, masked down behind the
  headline; footer bottom right, clamp(340px,42vw,520px), 2.5% (half
  the tiled strength). Shiny night stars untouched.
- Hero Donate removed (capsule has it); quiet Prayer times + Programs
  glass CTAs side by side, not stacked slabs.

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML, 2,204
internal refs (mega-menu links gone), zero broken/unversioned/duplicate/
missing/unlabelled; JS syntax clean; secret scan clean; no hamburger,
mega-menu or mobile-sheet markup in output. No VM screenshots —
real-browser QA must confirm: 360/443px logo size and capsule scroll,
fade and snap, current-button reveal, More panel position and touch
close behaviour, watermark recognisable but quiet, desktop bar.

## Phone capsule rebuilt — Dec 10, 2026 (after e8d3221)

QA verdict on the scrollable capsule: annoying and broken (only Prayer
and a fade-clipped Donate visible, truncated "ograms" at rest).
Horizontal nav scroll is deleted entirely — CSS, snap, fade, spacer
and the JS reveal code.

- Desktop/tablet (768px+): one row as before, logo + Prayer / Donate /
  Free Qur'an / Programs / Events capsule + More; 768-991px compacted
  (50px logo, 13px labels) to fit honestly.
- Phone (<=767px): one integrated sticky glass bar, two rows, utility
  strip removed (countdown is in the hero and in Prayer). Row 1: 48px
  stacked logo + More. Row 2: full-width capsule, all five buttons
  visible at once, 42px targets, sharing the row by label. Full
  "Free Qur'an" at 443px; under 420px it shortens to "Qur'an"
  (aria-label keeps the full name), so 360px keeps breathing room.
  Total sticky height 113px; anchors get scroll-padding-top.
- Active vs Donate is unambiguous: the sliding indicator is now a
  filled deep-green glossy pill with a cream label (JS marks the pill
  it is under; no-JS fallback paints the same fill), and Donate is a
  normal pill with a lime dot and ring, never solid. Donate is in the
  indicator system, so on Donations it takes the green fill itself.
  More also takes the green fill when a More page is current.
- Glass strengthened day and night: the navbar is translucent with
  blur/saturate throughout (80% cream by day, 76% chrome + faint stars
  on dark), not flat solid; capsule and More get a brighter sheen,
  white hairline plus a green outer hairline, deeper shadow and inset
  highlights. Scrolling only deepens the shadow. No-blur and
  reduced-transparency fallbacks cover navbar, capsule and More.
- Watermark: one large TIC mark, deliberate now — hero 10% dark /
  7.5% day (was 4.5/3.5), gentler centre mask, pulled in from the
  edge; footer 7% (was 2.5%), raised into view. Still above the
  gradient and below content, shiny stars untouched.
- More panel: 252px (was 300), sans 16px main links at 44px, 40px
  rest — a small glass menu, not a serif slab.

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML,
2,204 internal refs, zero broken/unversioned/duplicate/missing/
unlabelled; JS syntax clean; secret scan clean; no nav overflow-x,
snap or fade left in output (table-wrap scroll only). Label-width
estimate at 13px leaves roughly 13px padding per button at 360px and
22px at 443px. No VM screenshots — real-browser QA must confirm:
360/443px two-row fit and sticky height, glass blur over hero/posters
day and night, indicator slide and cream-on-green, Donate dot/ring,
watermark recognisable but quiet, More panel size/position, 768px
one-row fit, desktop.

## Phone polish — Dec 10, 2026 (after 2491f5d)

QA: fit passes; More panel too transparent, Free Qur'an shortened,
two-row sticky bar always tall, Donate ring competing with active,
glass flat, watermark a muddy smudge.

- More dropdown is near-opaque frosted glass in every theme: 95%
  surface, 30px blur, sheen and hairline kept. Headlines cannot bleed
  through the links.
- Full "Free Qur'an" at every width; the shortened label and its
  markup are deleted. 360-419px uses 12.5px semibold, 3px pill
  padding and no capsule gaps (labels about 21em / 263px, about 305px
  all-in inside a 348px row at 360px by estimate).
- Phones: scrolling down shrinks the logo row (48px logo to 32px,
  More 42 to 36px, capsule targets 42 to 40px, about 113px to 93px);
  scrolling up or reaching the top restores it. Accumulated-travel
  hysteresis (down past 180px + 48px, up 32px, reset under 80px) so
  it cannot flap; 260ms transitions, reduced motion instant, liquid
  indicator re-placed after the transition.
- Donate is one small lime dot only, no ring or halo; the filled
  deep-green active indicator is clearly the strongest element.
- Glass deepened: layered top sheen and diagonal highlight, brighter
  hairlines, inset top/bottom edges and deeper shadows on navbar,
  capsule and More, day and night, labels unchanged.
- Watermark: one crisp whole TIC mark, unmasked and uncropped, in the
  empty top-right of the hero (140-300px, 13% dark / 9% day) and the
  footer upper right (180-300px, 10%), away from the prayer card and
  copyright. Shiny stars untouched.

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML,
2,204 internal refs, zero broken/unversioned/duplicate/missing/
unlabelled; JS syntax clean; secret scan clean. No VM screenshots —
real-browser QA must confirm: 360px full-label fit, More panel
readability day/night, compact/restore scroll feel and indicator
position, watermark placement against sun/moon, desktop.

## Opaque dropdown, compact fix, S25 Ultra edges — Dec 10, 2026 (after fe0adc0)

QA fail (More ghosts hero, watermark soft, header never compacts), then
the user: nav capsule a little too rounded, "something like s25 ultra
edge", expanded site-wide — every element with rounding.

Root causes found:

- Dropdown: the navbar's own backdrop-filter makes it a backdrop
  root, so the panel's 30px blur could never sample the hero behind
  it; the remaining 5% alpha ghosted the headline through unblurred.
  Panel is now 100% opaque solid in every theme (#fdf9ef day/base,
  --t-glass-solid dark, sheen gradient over it), with extra
  specificity so .nav-panel glass fallbacks cannot re-alpha it.
  Generated CSS verified: no alpha base.
- Compact: accumulated-travel state machine reset on every direction
  change (scroll anchoring, small scroll up, restored position), so
  it could sit deep in the page uncompacted. Replaced with position
  only: compact past 160px, restore under 80px, 80-160 keeps state
  (gap wider than the ~20px shrink, cannot flap), rAF passive
  scroll + resize, indicator re-placed after the transition.
  Threshold logic unit-checked in Node, including jump-to-footer.
- Watermark: 300 CSS px upscaled the mark (spec lists it to 512px)
  past native on retina, at an opacity where edges feather. Now
  hero 120-200px at 17% dark / 12% day, footer 140-220px at 14%,
  no mask, no blur. Native pixel size could not be re-fetched this
  pass (CDN image returned no readable content), so sizing is
  inside the documented 512px at 2x; QA must confirm sharpness.

S25 Ultra edge system, site-wide (every border-radius audited in
source and generated CSS; no 999px pills, nothing rectangular over
16px): chips/tags/badges 8, inputs/small controls/captions/
breadcrumbs/filter chips 10, buttons 12, nav capsule and More 15,
nav inner indicator/buttons 12 (15 - 3 padding; 13 under 420px
where padding is 2), cards/media/posters/tables/forms 14, large
glass (prayer card was 24, dropdown 20, loan, display, filter bar,
announcements) 16. Concentric: dropdown rows 9 (16-7), filter bar
16 = 10 + 6 padding, sticky bar 16/11, inner images and date chip
10, poster 6, progress 3, skeleton 6, checkbox 5, eyebrow 2,
favicon rx 8. Focus outlines follow each element's own radius.
True circles kept: sun/moon, stars, status/Donate dots, radios,
round icon/carousel/play/step/social buttons; Instagram/YouTube
glyphs unchanged. No toasts/modals exist.

Verification: rebuild 48+404+20; npm test 20/20; checker 69 HTML,
2,204 refs, zero broken/unversioned/duplicate/missing/unlabelled;
JS syntax clean; secret scan clean; generated radius audit clean.
Real-browser QA must confirm: dropdown fully opaque day/night,
header compacts past 160px and restores at top, watermark sharp,
S25 edges satisfying not boxy, indicator nesting, desktop.

## Dropdown regression, one feed, prayer PDF — Dec 10, 2026 (after 2aaa185)

- More dropdown HARD FAIL root cause: pure CSS specificity. The opaque
  base `.navbar .nav-more .nav-more__panel` (three classes, opacity 0)
  outranked `.nav-more__panel.is-open` (two classes, opacity 1), so JS
  flipped aria-expanded and added is-open while opacity stayed 0.
  Not clipping, z-index or JS. Open rule is now
  `.navbar .nav-more .nav-more__panel.is-open` (four classes) with
  opacity 1 / visibility visible / pointer-events auto; base gains
  visibility hidden + pointer-events none with delayed visibility on
  close; JS uses a guarded double rAF. A generated-CSS cascade test
  now proves the open state wins opacity/visibility/pointer-events.
- Corners tightened again: chips 7, controls/inputs 8, buttons 10,
  nav 12 with 9 inner (10 under 420px where padding is 2), cards/
  images/forms 10, large glass panels 12 maximum. Concentric: dropdown
  rows 5, filter 12 = 8 + 4, sticky 12/7, favicon rx 6. True circles
  kept. Header compacts a little more (about 88px, 38px targets).
- Watermark: no local logo and no vector mark exist (SVG lockups carry
  the full wordmark); the only mark is a soft-edged PNG. Capped at
  128 CSS px hero and footer, slightly quieter, no blur/mask/shadow,
  so its alpha fringe collapses instead of smearing. QA must confirm.
- Programs & Events is ONE (user: "Programs and event is one", "Not
  separate"): capsule is Prayer, Donate, Free Qur'an, Programs &
  Events. No tabs, no sections — one feed, upcoming events first when
  real, then all 24 programs, past events last, Program/Event label
  on every card, one All/Classes/Weekly/Services/Community filter.
  /programs/ and /events/ ship the same page; details unchanged;
  the nav item lights for both sections and their details. Footer,
  hero and 404 labels merged; Explore Events tile lands on the feed.
- Prayer: monthly table removed from the page. One "Download monthly
  timetable" button makes a real one-page PDF in the browser, no
  dependency, from the same pipeline and fields as the old table
  (Date, Fajr, Dhuhr, Asr, Maghrib, Isha): iqamah only if published
  and approved, otherwise adhan labelled adhan in the status line and
  the PDF, with month, Toronto, source and today highlighted. Button
  disabled while loading and on source failure, honest status, no
  fake file. PDF unit-tested (31 rows, exact xref) and a sample
  verified with pdfinfo/pdftotext: 1 page, letter.

Verification: rebuild 48+404+20; npm test 22/22; checker 69 HTML,
2,184 refs, zero broken/unversioned/duplicate/missing/unlabelled;
JS syntax clean; secret scan clean; generated radius audit clean.
Real-browser QA must confirm: More panel actually appears top/
scrolled/day/night, 360px four-label fit, unified feed, PDF download
on a phone, watermark sharpness, desktop.

## Header sky glass — Dec 10, 2026 (after 6da36d8)

User screenshot of the night nav, exact: "Also I don't think this
matches the theme little too white and not really stary yk what I
mean", "Idk I just dont like it". He was right: the dark capsule was
cream at 9% under white at 26%/20% with a 36% cream border and a 42%
white inset rim, over a 76% chrome — pale grey-green, no sky in it.

- Night: header is the hero's own night (deep navy rgba(4,11,24) at
  the top into deep green rgba(9,32,21), 84% base, blur kept), capsule
  and More a step lighter at deep green-navy rgba(10,31,28,.58) with a
  navy-to-green tint, faint cool hairline rgba(139,189,165,.27), dark
  shadow, no white sheen or rim anywhere in the nav. Stars are the
  same --star-* colours as the starfield, placed not tiled: 12 across
  the header, 8 along the capsule's top/bottom edges, 3 on More, so
  none speckles a label. Active is deep green #17452a with a soft
  green glow; cream labels, Donate lime dot. Composited capsule is
  about #0c201f over the hero and #112625 even over a white poster
  (cream 14.3:1, green-300 8.4:1 worst case).
- Dawn/dusk: same construction, stars fade via --star-*, warm horizon
  radial at the lower right (amber rgba(238,168,84,.26) dawn, ember
  rgba(232,130,80,.24) dusk), dawn greener, dusk bluer.
- Day (and no-JS base): hero sky glass, not flat white — blue
  rgba(169,214,232) top, sunlight radial rgba(247,220,143) upper
  right, warm cream horizon, green hairline instead of a white rim;
  the flat cream day navbar override is deleted. Ink on the capsule
  about 12.8:1 even over a dark block.
- Dropdown: still 100% opaque and the cascade test still proves the
  open state wins; dark base is now solid --t-nav-panel (#081714
  night, #0d1a15 dawn, #0c141b dusk) with faint stars and horizon
  painted over it, day is sky into warm cream over #fdf9ef.
- Untouched: S25 radii, four nav items, compaction, indicator
  mechanics, all functions. No-blur/reduced-transparency fallbacks
  still go opaque (stars drop there, panel keeps its solid sky).
  New test guards against the milky capsule returning.

Verification: rebuild 48+404+20; npm test 23/23; checker 69 HTML,
2,184 refs, zero broken/unversioned/duplicate/missing/unlabelled; JS
syntax clean; secret scan clean; radii unchanged. Real-browser QA
must confirm: night capsule reads as sky and stars are visible but
not dust, dawn/dusk horizon, day sunny not white, dropdown opaque
and visible, scrolled over posters, desktop.

## Prayer-time hero headline — Dec 10, 2026 (after 710ff6d)

User: headline changes 5 times a day exactly on the salah time to a
hadith or reminder, no border, exact same everything just text, and
if someone is looking at that exact time it must appear elegantly.

- Boundaries are the real Toronto adhan timestamps from tic-prayer.js
  (iqamah unpublished). One precise timeout to the next adhan, not a
  minute poll; exact instant belongs to the new prayer; before Fajr
  is Isha; tomorrow's Fajr included; Toronto midnight, hidden-tab
  throttling (focus/visibility catch-up) and data refresh handled.
  Partial/out-of-order/down data leaves the original community
  headline, which is also the no-JS text.
- Same Bismillah, serif, alignment and sky; no card/border/badge.
  Three lines reserved, balanced wrap, longer texts step down
  slightly. Small source line only. Live change: 520ms fade/blur/rise
  out, 130ms pause, words rise in from blur with a capped stagger,
  source last (about 1.7s). Reduced motion swaps instantly.
  aria-live polite, atomic.
- Texts verified against Sunnah.com / Quran.com Dec 10, 2026:
  Fajr "The two rak'ahs at dawn are better than this world and what
  it contains." (Sahih Muslim 725a); Dhuhr "If they knew the reward
  of the Zuhr prayer in the early moments of its stated time, they
  would race for it." (Sahih al-Bukhari 615, excerpt); Asr "Whoever
  prays the two cool prayers ('Asr and Fajr) will go to Paradise."
  (Sahih al-Bukhari 574); Maghrib "So remember Me; I will remember
  you. And be grateful to Me and do not deny Me." (Qur'an 2:152,
  Sahih International); Isha "He who observed the 'Isha' prayer in
  congregation, it was as if he prayed up to midnight." (Sahih
  Muslim 656a, excerpt).
- Small QA fixes: day watermark smaller/quieter in the corner, clear
  of the Basmala; More dropdown 252px to 232px.

Tests cover exact boundary, before-Fajr Isha, exact delay to next
adhan including tomorrow's Fajr, partial/out-of-order rejection and
Toronto midnight. Real-browser QA must confirm the transition feel,
hero height on phone, and desktop.

## Theme preview persistence — Dec 10, 2026 (after 4597858)

User: day preview turned night when switching pages, because
?theme=day only lived in that page's URL. The inline head core now
stores a valid ?theme=night|dawn|day|dusk in sessionStorage
(tic-theme-override) before CSS and restores it on later pages in the
same tab, so internal navigation keeps the preview with no flash.
?theme=auto clears it and returns to real Toronto time. Invalid
params change nothing, bogus stored values are dropped, blocked
storage falls back to page-only preview / real time, and visitors
with no param and no stored preview are unaffected. tic-theme.js and
the hero disc already key off TICTheme.override, so the restored
override is never re-decided and parks the matching sun/moon.
Tests simulate page loads sharing one tab store: persistence,
replacement, invalid param, auto clear, bogus and blocked storage.

## TEMPORARY forced day — Dec 10, 2026 (after 55a11c4)

User asked to force day from here: refresh or click anything and it
stays day until he tells us to bring it back to normal. No second
copy; this is the same site. One flag in
src/assets/js/tic-theme-core.js, inlined before CSS on every page:

  var FORCE_THEME = 'day';

While set it outranks real Toronto time, prayer-data refinement,
?theme= params (including auto/night) and stored session previews,
so homepage, logo, nav and every internal page stay day with no
flash; the hero disc parks in day. Prayer times, countdown and the
adhan headline still use real time. RESTORE NORMAL: change that one
line to var FORCE_THEME = null; then rebuild — real-time and preview
logic is unchanged and still tested (tests load the same code with
the flag null, plus a verbatim shipped-flag test).

## Water nav glass — Dec 10, 2026 (after bba1c83)

User on the day capsule: "make light as weight not too like weight
empty the inside of water" — lightweight, hollow inside, like water.
The sky-filled capsule and solid dark-green More read as heavy plastic.

- Architecture fix first: the blur moved off .navbar onto
  .navbar::before. A backdrop filter on the bar made it a backdrop
  root, so capsule and dropdown could never sample/blur the page
  behind them (also the old dropdown ghosting). Now they really can.
- Empty centres, glass only at the edges (thin rim, bright top lip,
  faint bottom refraction, tiny soft shadow): day header 14% tint
  at rest / 50% scrolled (14px blur), capsule+More 7% centre, 9px
  blur; night header 20% / 66%, capsule 5% with crisp stars in the
  glass; dawn/dusk 22% / 68%, 5%, warm horizons kept.
- Active indicator and More-current: translucent green water, 24%
  day (ink label) / 28% dark (cream), brighter rim — no solid block
  anywhere. Donate dot unchanged.
- Dropdown is the one frosted piece: 64% day / 68-70% dark with a
  real 28px blur of the page, so the headline dissolves instead of
  competing; cascade test still proves open wins. No-blur/reduced-
  transparency fallbacks go opaque, dropdown included.
- Untouched: S25 radii, layout, compaction, FORCE_THEME day.

Real-browser QA must confirm: capsule reads empty/water at rest and
over posters, logo/labels readable scrolled over dark sections,
active tint obvious enough, dropdown frost readable, night stars.

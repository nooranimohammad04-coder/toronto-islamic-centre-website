// Toronto Islamic Centre — dependency-free static site generator.
// Node >= 18, no npm install. Output: docs/ (GitHub Pages, main branch /docs).
// Every internal link and asset is RELATIVE to the page's route depth, so the
// site works at the GitHub Pages project subpath
// (/toronto-islamic-centre-website/) and later at a custom-domain root.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentVersion } from './asset-version.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs');
const warn = (m) => console.warn('[build] ' + m);
const readJSON = (p, fallback) => {
  const f = join(ROOT, p);
  if (!existsSync(f)) { if (fallback !== undefined) { warn('missing ' + p + ' — using fallback'); return fallback; } throw new Error('Missing required data file: ' + p); }
  return JSON.parse(readFileSync(f, 'utf8'));
};

const site = readJSON('src/data/site.json');
const programs = [...readJSON('src/data/programs.json')].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
const events = readJSON('src/data/events.json');
const announcements = readJSON('src/data/announcements.json');
const videos = readJSON('src/data/videos.json');
const redirects = readJSON('src/data/redirects.json', []);
const config = readJSON('src/config/site.config.json', {
  launch: { enabled: false, siteUrl: 'https://torontoislamiccentre.com' },
  forms: { endpoint: '', contactEmail: site.email }, prayer: {},
});
const LAUNCH = config.launch?.enabled === true;
const SITE_URL = String(config.launch?.siteUrl || 'https://torontoislamiccentre.com').replace(/\/+$/, '');
/* Blank endpoint = no backend. The build must say so above every form
   and disable submission, not leave it to a post-submit JS message. */
const FORMS_CONNECTED = !!String(config.forms?.endpoint || '').trim();
const DIRECTIONS_URL = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(site.address.full);

/* ---------------- helpers ---------------- */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Public text: strip markdown bold and drop internal TBD/confirm sentences.
const pub = (v) => String(v ?? '').replace(/\*\*/g, '')
  .replace(/[^.!?]*\b(TBD|confirm (the|with|whether|it is)[^.!?]*)\b[^.!?]*[.!?]?/gi, '')
  .replace(/\s{2,}/g, ' ').trim();
const has = (v) => { const s = pub(v); return s && !/^(tbd|n\/a|—|-)$/i.test(s) ? s : ''; };
const slugify = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cleanRoute = (v) => String(v ?? '').replace(/^\/+|\/+$/g, '');
const prefix = (route) => { const d = cleanRoute(route) ? cleanRoute(route).split('/').length : 0; return d ? '../'.repeat(d) : './'; };
// Relative URL from `route` to a directory route ('' = home) or, with file=true, a file.
const url = (route, target = '', suffix = '') => prefix(route) + (cleanRoute(target) ? cleanRoute(target) + '/' : '') + suffix;
const fileUrl = (route, target) => prefix(route) + cleanRoute(target);
const todayTO = new Intl.DateTimeFormat('en-CA', { timeZone: site.timezone || 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const isoDay = (v) => String(v ?? '').slice(0, 10);
const fmtDate = (v) => { const d = isoDay(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return has(v); const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, day))); };
const moneyLong = (v) => v >= 1e6 ? '$' + String(Math.round(v / 1e5) / 10).replace(/\.0$/, '') + ' million'
  : '$' + Number(v).toLocaleString('en-CA');
/* Search text: the page's full visible wording, never truncated.
   Scripts, styles, noscript fallbacks, skeletons/loading lines, the
   honeypot and anything rendered hidden are dropped first, so search
   cannot match words a visitor never sees. The hidden-element pass is
   deliberately shallow (p/div/span, no nesting) — that is all the
   generator emits hidden; anything nested would need a real parser. */
const stripTags = (h) => h
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<div class="honeypot"[\s\S]*?<\/div>/g, ' ')
  .replace(/<div class="skeleton"[^>]*>[\s\S]*?<\/div><\/div>/g, ' ')
  .replace(/<(p|div|span)\b[^>]*\shidden(?:\s[^>]*)?>[\s\S]*?<\/\1>/g, ' ')
  .replace(/<[^>]*(?:data-prayer-loading|data-monthly-download-status|class="loading-text")[^>]*>[\s\S]*?<\/[^>]+>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const humanLabel = (v) => { const t = String(v ?? '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
const safeJSON = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

// Order matters: tic-theme (adhan refinement + minute re-check) registers
// before tic-hero-sky, so the hero always reads the just-updated data-theme.
const JS_FILES = ['tic-fluid-type.js', 'tic-prayer.js', 'tic-headline.js', 'tic-theme.js', 'tic-hero-sky.js', 'tic-loan-figures.js', 'tic-nav.js', 'forms.js', 'site.js'];
/* Theme decision, inlined verbatim in <head> before the stylesheet (no
   flash of the wrong theme). Single source: tests load this same file. */
const THEME_CORE = readFileSync(join(ROOT, 'src/assets/js/tic-theme-core.js'), 'utf8').trim();
if (/<\/script/i.test(THEME_CORE)) throw new Error('tic-theme-core.js must not contain a closing script tag');
/* Cache busting: every local CSS/JS URL carries ?v=<hash of its contents>,
   so a deploy that changes an asset also changes its URL and no browser or
   CDN cache can pair new HTML with stale CSS/JS (the Dec 10 re-QA failure:
   new logo markup, old stylesheet). Unchanged assets keep their URL. The
   inline theme core needs none — it ships inside the HTML itself. */
const ASSET_SOURCES = { 'assets/css/site.css': 'src/assets/css/site.css',
  ...Object.fromEntries(JS_FILES.map((f) => ['assets/js/' + f, 'src/assets/js/' + f])) };
const ASSET_VERSIONS = Object.fromEntries(Object.entries(ASSET_SOURCES).map(([dest, src]) => {
  const f = join(ROOT, src);
  if (!existsSync(f)) throw new Error('Missing asset: ' + src);
  return [dest, contentVersion(readFileSync(f))];
}));
const assetUrl = (route, target) => fileUrl(route, target) + '?v=' + ASSET_VERSIONS[cleanRoute(target)];
/* The search index is only known once every page exists, so the search page
   carries this token and the end of the build swaps in the index's own
   content hash (and fails if the token is not there to swap). */
const SEARCH_INDEX_TOKEN = '__TIC_SEARCH_INDEX_VERSION__';
const pages = []; // {route,title,description,type,text}

/* Centre's own original-site assets (preview hotlinks to the current Webflow
   CDN; re-host before official launch if needed). Exact URLs from the rebuild
   spec / original pages only. Real program/event poster URLs, captured from
   the original /programs, live in src/data (`poster`); items with no poster
   keep the designed branded artwork below. */
const CDN = 'https://cdn.prod.website-files.com/6aa2d782632b6a1b74e48617/';
const ASSETS = {
  logo: CDN + '6aa7425b7c6fd66c86bbb9d5_logo-horizontal-colorful.svg',
  logoWhite: CDN + '6aa7425b2125ef805b40cc51_logo-horizontal-white.svg',
  mark: CDN + '6ac42531724b479f1791ff12_Logo-No-Text.png',
  masjid: CDN + '6abc18fb2a491762818c4051_masjid.avif',
  volunteers: CDN + '6aa9d6dc12840dc536a70390_de4a9d7d-2b14-4e23-8e6f-efe47df370fe.webp',
  quran: CDN + '6b1877291ce429736665c291_DSC05740%20(1).jpg',
  qr: CDN + '6abce1a21793fd86ae4a8c68_tic-website-qr.svg',
};
const YT_THUMBS = { k5pR4sb0WaQ: 'maxresdefault', s1IZpdFA4H8: 'maxresdefault', rOgLcdJ2TL4: 'oardefault', i_M8UyzOnT8: 'oardefault' };
const thumb = (v) => { const id = (String(v.url||'').match(/[?&]v=([\w-]+)/)||[])[1]; return id && YT_THUMBS[id] ? `https://i.ytimg.com/vi/${id}/${YT_THUMBS[id]}.jpg` : ''; };
const ARABIC = { 'weekend-school':'مدرسة','quran-class-sisters-7':'قرآن','deen-intensive':'دين','tafsir-of-the-short-surahs':'تفسير','seerah-of-the-prophet':'سيرة','arabic-for-adults':'عربي','islamic-heritage-lessons':'تراث','new-muslim-foundations':'نور','street-dawah-for-brothers':'دعوة','quran-hifz-and-tajweed':'حفظ','sisters-quran-intermediate':'تلاوة','quran-tafsir-for-sisters-18':'تفسير','quran-tafsir-and-islamic-history':'تاريخ','hearts-that-build-ummah':'قلوب','tic-muay-thai':'قوة','youth-night':'شباب','sisters-circle':'أخوات','tafsir-halaqa':'حلقة','quran-circle':'قرآن','hifz-program':'حفظ','nikah-and-marriage':'نكاح','janazah':'رحمة','zakat-clinic':'زكاة','family-counselling':'أسرة' };
const tone = (slug) => [...String(slug)].reduce((a,c)=>a+c.charCodeAt(0),0) % 4;
/* Real poster: landscape frame, poster contained (never cropped), the same
   image blurred behind as colour-matched side fill. Frame aspect-ratio in CSS
   reserves the space, so no CLS while the CDN image loads. */
const posterMedia = (item, cls='', { eager=false, overlay='' }={}) => `<div class="card-media card-media--poster ${cls}">
<img class="card-media__blur" src="${esc(item.poster)}" alt="" aria-hidden="true" width="960" height="600" loading="${eager ? 'eager' : 'lazy'}" decoding="async">
<img class="card-media__poster" src="${esc(item.poster)}" alt="Poster for ${esc(item.name)}" width="960" height="600" loading="${eager ? 'eager' : 'lazy'}" decoding="async">${overlay}</div>`;
const programMedia = (p, cls='', opts={}) => p.poster ? posterMedia(p, cls, opts)
  : `<div class="card-media card-media--branded ${cls}" data-tone="${tone(p.slug)}" role="img" aria-label="${esc(p.name)} program artwork">
<img class="branded__mark" src="${ASSETS.mark}" alt="" width="48" height="48" loading="lazy">
<p class="branded__arabic" lang="ar" dir="rtl" aria-hidden="true">${esc(ARABIC[p.slug] || 'علم')}</p>
${has(p.days) ? `<p class="branded__day" aria-hidden="true">${esc(pub(p.days))}</p>` : ''}</div>`;
const photoFrame = (src, alt, caption='', cls='') => `<figure class="photo-frame ${cls}"><img src="${src}" alt="${esc(alt)}" width="1200" height="900" loading="lazy">${caption ? `<figcaption class="photo-caption">${esc(caption)}</figcaption>` : ''}</figure>`;
const ICONS = {
  prayer: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3c3 3.5 5 5.5 5 9v9H7v-9c0-3.5 2-5.5 5-9z"/><circle cx="12" cy="2" r="1" fill="currentColor"/></svg>',
  visit: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  learn: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h14"/></svg>',
  give: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.3-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.7-9 9-9 9z"/></svg>',
  instagram: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>',
  youtube: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" stroke="none"/></svg>',
  tiktok: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.5 2.5 2.3 4.3 5 4.7"/></svg>',
  play: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
};

/* ---------------- shared fragments ---------------- */
const jumuahHooks = () => (site.jumuah || []).map((j) =>
  `<div data-jumuah-sitting data-order="${esc(j.order)}" data-khutbah="${esc(j.khutbah)}" data-iqamah="${esc(j.iqamah)}" hidden></div>`).join('');

/* Active nav state from the route itself: exact page, or the section a
   detail page belongs to (programs/x lights Programs). */
const navState = (route, target) => {
  const r = cleanRoute(route);
  const ts = (Array.isArray(target) ? target : [target]).map(cleanRoute);
  if (ts.includes(r)) return ' is-current" aria-current="page';
  return ts.some((t) => t && r.startsWith(t + '/')) ? ' is-current" aria-current="true' : '';
};
const navPill = (route, target, label, cls = '', attrs = '') =>
  `<a class="nav-link${cls}${navState(route, target)}" data-nav-pill${attrs} href="${url(route, Array.isArray(target) ? target[0] : target)}">${label}</a>`;

/* Exact top bar (user, Dec 10 2026): Prayer, Donate, Free Qur'an,
   and Programs & Events as ONE button at logo level, plus ONE dropdown
   category, More, holding About / Announcements / Volunteer first and
   the rest below so nothing is lost. No hamburger, no mega-menus.
   On phones the bar is two honest rows (logo + More, then the full
   capsule): all four buttons visible at once, never scrolled or cut. */
const MORE_ROUTES = ['about','announcements','volunteer','contact','khutbahs','live-stream','search'];
const moreLink = (route, target, label, cls = '') =>
  `<a class="nav-more__link${cls}${navState(route, target)}" href="${url(route, target)}">${label}</a>`;

function header(route) {
  const r = cleanRoute(route);
  const moreCurrent = MORE_ROUTES.some((t) => r === t || r.startsWith(t + '/'));
  return `<header class="site-header">
<div class="top-bar"><div class="top-bar__inner container">
<a class="top-bar__prayer" href="${url(route, 'prayer')}"><span class="top-bar__dot" aria-hidden="true"></span><span data-prayer-loading>Loading prayer times…</span><noscript>Prayer times</noscript><span data-hero-next-name></span> <span data-hero-next-time></span> <span data-hero-countdown></span></a>
<p class="top-bar__contact">${esc(site.address.street)}, ${esc(site.address.city)} · <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> · <a href="mailto:${esc(site.email)}">${esc(site.email)}</a> · <a href="${url(route, 'search')}">Search</a></p>
</div></div>
<nav class="navbar" aria-label="Primary"><div class="navbar-content container">
<a class="brand" href="${url(route)}" aria-label="${esc(site.name)} — home"><img class="brand__logo brand__logo--colour" src="${ASSETS.logo}" alt="${esc(site.name)}" width="220" height="48"><img class="brand__logo brand__logo--white" src="${ASSETS.logoWhite}" alt="" aria-hidden="true" width="220" height="48"></a>
<div class="nav-quick" data-nav-capsule role="group" aria-label="Main pages"><span class="nav-liquid" data-nav-liquid aria-hidden="true"></span>${navPill(route, 'prayer', 'Prayer')}${navPill(route, 'donations', 'Donate', ' nav-donate')}${navPill(route, 'order-free-quran', "Free Qur'an")}${navPill(route, ['programs','events'], 'Programs &amp; Events')}</div>
<div class="nav-more" data-nav-more>
<button class="nav-more__button${moreCurrent ? ' is-current' : ''}" type="button" data-nav-more-button aria-expanded="false" aria-haspopup="true" aria-controls="nav-more-panel">More<span class="nav-more__chevron" aria-hidden="true"></span></button>
<div class="nav-panel nav-more__panel" id="nav-more-panel" data-nav-more-panel hidden>
<nav class="nav-more__main" aria-label="More pages">
${moreLink(route, 'about', 'About')}
${moreLink(route, 'announcements', 'Announcements')}
${moreLink(route, 'volunteer', 'Volunteer')}
</nav>
<nav class="nav-more__rest" aria-label="Also at the centre">
${moreLink(route, 'contact', 'Contact')}
${moreLink(route, 'khutbahs', 'Khutbahs and videos')}
${moreLink(route, 'live-stream', 'Live stream')}
${moreLink(route, 'search', 'Search')}
</nav>
<p class="nav-more__phone"><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a></p>
</div></div>
</div></nav></header>`;
}

const honeypot = () => `<div class="honeypot" aria-hidden="true"><label>Website <input type="text" name="website" autocomplete="off" tabindex="-1"></label></div>`;
const formStatus = () => `<div class="form-status" data-form-status role="status" aria-live="polite" hidden></div>`;
/* Above EVERY tic form. Disconnected: fields stay visible (the preview
   should look finished and show what the centre asks for) but the
   notice comes first, personal details are warned off, and the submit
   button is disabled with this notice as its description. forms.js
   keeps its own honest unconfigured path for implicit submission.
   Contact details are plain text here on purpose: footer/green-section
   link colours would be near-invisible on the cream notice.
   No-JS gets its own line either way — the forms submit through JS, and
   method="post" keeps a no-JS attempt out of the URL. */
const formNotice = (id, { compact = false } = {}) => `${FORMS_CONNECTED ? '' : compact
  ? `<p class="notice" id="${id}"><strong>Online signup is not connected yet</strong> — nothing entered here is sent or saved. Call ${esc(site.phoneDisplay)} or email ${esc(site.email)} instead.</p>`
  : `<div class="notice" id="${id}"><p><strong>Online submission is not connected yet.</strong> The form is shown so you can see what the centre asks for, but nothing entered here is sent or saved and the submit button is disabled — please do not enter personal details here yet. Call ${esc(site.phoneDisplay)} or email ${esc(site.email)} instead.</p></div>`}
<noscript><p class="notice">This form also needs JavaScript, which is off in your browser. Call ${esc(site.phoneDisplay)} or email ${esc(site.email)} instead.</p></noscript>`;
const submitButton = (label, noticeId, cls = 'button button--primary') =>
  `<button class="${cls}" type="submit"${FORMS_CONNECTED ? '' : ` disabled aria-describedby="${noticeId}"`}>${esc(label)}</button>`;

function bulletinForm(id, placeholder) {
  return `${formNotice(id + '-notice', { compact: true })}
<form class="form bulletin-form" method="post" data-tic-form="bulletin" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<div class="field"><label class="field__label" for="${id}">Email address <span class="required-mark" aria-hidden="true">*</span></label>
<input id="${id}" name="Email" type="email" required autocomplete="email" placeholder="${esc(placeholder)}">
<p class="field__error" data-field-error hidden></p></div>
${honeypot()}${submitButton('Subscribe', id + '-notice')}${formStatus()}</form>`;
}

function footer(route, { bulletin = true } = {}) {
  const s = site.social || {};
  return `<footer class="footer"><div class="container footer__grid">
<div class="footer__brand"><img class="footer__logo" src="${ASSETS.logoWhite}" alt="${esc(site.name)}" width="240" height="52" loading="lazy"><p class="footer__heading">Come and pray with us</p>
<p>${esc(site.address.full)}<br>Office: ${esc(site.officeHours)}<br><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a><br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
<p class="cluster"><a class="button button--donate" href="${url(route, 'donations')}">Donate</a> <a class="button button--secondary" href="${url(route, 'volunteer')}">Volunteer</a></p></div>
<nav aria-label="Take part"><p class="footer__heading">Take part</p><ul class="footer__links">
<li><a href="${url(route, 'prayer')}">Prayer times</a></li><li><a href="${url(route, 'programs')}">Programs &amp; Events</a></li><li><a href="${url(route, 'volunteer')}">Volunteer</a></li>
<li><a href="${url(route, 'live-stream')}">Live stream</a></li><li><a href="${url(route, 'khutbahs')}">Khutbahs and videos</a></li>
<li><a href="${url(route, 'display')}">Masjid Display</a></li></ul></nav>
<nav aria-label="About"><p class="footer__heading">About</p><ul class="footer__links">
<li><a href="${url(route, 'about')}">About the centre</a></li><li><a href="${url(route, 'announcements')}">Announcements</a></li>
<li><a href="${url(route, 'community-loan')}">The community loan</a></li><li><a href="${url(route, 'order-free-quran')}">Order a free Qur'an</a></li>
<li><a href="${url(route, 'contact')}">Contact</a></li><li><a href="${url(route, 'search')}">Search</a></li></ul></nav>
${bulletin ? `<div><p class="footer__heading">The weekly bulletin</p><p>Prayer changes, programs and announcements.</p>
${bulletinForm('footer-bulletin-email', 'Email address')}</div>` : `<div><p class="footer__heading">Visit</p><p>${esc(site.address.full)}<br>Office: ${esc(site.officeHours)}</p><p><a class="text-link" href="${esc(DIRECTIONS_URL)}" rel="noopener">Directions</a></p></div>`}
</div>
<div class="container footer__bottom">
<p>Registered charity ${esc(site.charityNumber)}. Tax receipts issued for every donation.</p>
<p>${esc(site.address.street)}, ${esc(site.address.city)} — ${esc(site.phoneDisplay)} — ${esc(site.email)}</p>
<p class="social-chips">${s.instagram ? `<a class="social-chip" href="${esc(s.instagram)}" rel="noopener" aria-label="Instagram">${ICONS.instagram}</a>` : ''}${s.youtube ? `<a class="social-chip" href="${esc(s.youtube)}" rel="noopener" aria-label="YouTube">${ICONS.youtube}</a>` : ''}${s.tiktok ? `<a class="social-chip" href="${esc(s.tiktok)}" rel="noopener" aria-label="TikTok">${ICONS.tiktok}</a>` : ''}</p>
<p>© ${new Date().getFullYear()} ${esc(site.name)}.</p>
</div></footer>`;
}

/* No bottom sticky bar any more: the sticky top capsule is always
   there, so a second bar was clutter. */
/* No-JS fallback, in the build because it is markup state, not design:
   live prayer loading lines and the empty table go away (each table's
   noscript notice stays), dead filter/download controls go away, and
   the More panel becomes a plain wrapped row of links under a static
   (not sticky) navbar instead of a hidden dropdown nobody can open. */
const NOSCRIPT_STYLE = `<noscript><style>
[data-prayer-loading],[data-prayer-skeleton],[data-hero-skeleton],[data-prayer-table],
[data-monthly-download],[data-monthly-download-status],.filter-bar,.nav-more__button{display:none!important}
.navbar{position:static}
.navbar-content{display:flex;flex-wrap:wrap}
.nav-more{position:static;flex:1 1 100%}
.navbar .nav-more .nav-more__panel{display:flex!important;position:static;width:auto;
opacity:1;visibility:visible;pointer-events:auto;transform:none;flex-wrap:wrap;
align-items:center;gap:2px 10px;box-shadow:none}
.nav-more__main,.nav-more__rest{flex-direction:row;flex-wrap:wrap}
.nav-more__rest{margin:0;padding:0;border:0}
.nav-more__phone{margin:0}
</style></noscript>`;

function layout(route, { title, description, body, bare = false, notFound = false, bodyClass = '', bulletin = true, sticky = false, canonicalRoute }) {
  /* Canonical only in a launch build: the preview is noindex, and a
     canonical to the production domain would fight that. canonicalRoute
     lets the duplicate /events/ feed point at /programs/ at launch. */
  const canon = cleanRoute(canonicalRoute ?? route);
  const canonical = LAUNCH ? SITE_URL + '/' + (canon ? canon + '/' : '') : '';
  const org = { '@context': 'https://schema.org', '@type': 'Organization', name: site.name, description: site.description,
    email: site.email, telephone: site.phoneDisplay,
    address: { '@type': 'PostalAddress', streetAddress: site.address.street, addressLocality: site.address.city, addressRegion: site.address.province, postalCode: site.address.postalCode, addressCountry: 'CA' },
    ...(LAUNCH ? { url: SITE_URL } : {}), sameAs: Object.values(site.social || {}).filter(Boolean) };
  // 404 only: GitHub Pages serves this file at the unknown URL, so plain
  // relative links would resolve against that nested path. Derive the base
  // (project subpath when present, otherwise root) and set <base> before any
  // asset loads. Normal pages carry no base and no root-relative links.
  const notFoundScript = notFound ? `<script>(function(){if(location.protocol==='file:')return;var p=location.pathname,b=p.indexOf('/toronto-islamic-centre-website/')===0?'/toronto-islamic-centre-website/':'/';document.write('<base href="'+b+'">');})();</script>` : '';
  return `<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>${THEME_CORE}</script>
${notFoundScript}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${LAUNCH && !notFound ? `<link rel="canonical" href="${esc(canonical)}">` : '<meta name="robots" content="noindex, nofollow">'}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:image" content="${esc(ASSETS.masjid)}">
<meta property="og:image:alt" content="The Toronto Islamic Centre at ${esc(site.address.street)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ASSETS.masjid)}">
<meta name="theme-color" content="#1f4429">
${canonical && !notFound ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<link rel="icon" href="${ASSETS.mark}" type="image/png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri+Quran&amp;family=IBM+Plex+Sans:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&amp;family=Noto+Naskh+Arabic:wght@400;500;600&amp;display=swap">
<link rel="stylesheet" href="${assetUrl(route, 'assets/css/site.css')}">
${NOSCRIPT_STYLE}
<script>window.TIC_CONFIG = ${safeJSON(config)};</script>
<script type="application/ld+json">${safeJSON(org)}</script>
</head>
<body class="${esc([bodyClass, !bare && sticky ? 'has-sticky-bar' : ''].filter(Boolean).join(' '))}">
<a class="skip-link" href="#main">Skip to main content</a>
${jumuahHooks()}
${bare ? '' : header(route)}
<main id="main">
${body}
</main>
${bare ? '' : footer(route, { bulletin })}
${!bare && sticky ? `<nav class="sticky-bar is-hidden" aria-label="Quick actions"><a href="${url(route,'prayer')}">${ICONS.prayer}<span>Prayer</span></a><a class="sticky-bar__donate" href="${url(route,'donations')}">${ICONS.give}<span>Donate</span></a><a href="${esc(DIRECTIONS_URL)}" rel="noopener">${ICONS.visit}<span>Directions</span></a></nav>` : ''}
${JS_FILES.map((f) => `<script src="${assetUrl(route, 'assets/js/' + f)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

function addPage(route, title, description, body, opts = {}) {
  const html = layout(route, { title, description, body, ...opts });
  const file = opts.file || join(OUT, cleanRoute(route), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (!opts.exclude) pages.push({ route: cleanRoute(route), title, description, type: opts.type || 'Page',
    text: stripTags(body), inSearch: opts.search !== false, inSitemap: opts.sitemap !== false });
  return html;
}

const pageHero = (route, eyebrow, h1, lead = '', crumbs = []) => `<section class="page-hero${['volunteer','contact','search'].includes(cleanRoute(route)) ? ' page-hero--compact' : ''}" data-hero-tone="${tone(cleanRoute(route).split('/')[0] || route)}"><div class="page-hero__inner container">
${crumbs.length ? `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="${url(route)}">Home</a></li>${crumbs.map((c) => c.route !== undefined ? `<li><a href="${url(route, c.route)}">${esc(c.label)}</a></li>` : `<li aria-current="page">${esc(c.label)}</li>`).join('')}</ol></nav>` : ''}
${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${esc(h1)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}
</div></section>`;

const section = (inner, cls = '') => `<section class="section ${cls}"><div class="container">${inner}</div></section>`;
const heading = (eyebrow, h2, lead = '') => `<div class="section-heading" data-reveal>${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h2>${esc(h2)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div>`;

/* ---------------- prayer fragments ---------------- */
function prayerTable({ compact = false } = {}) {
  const rows = [['fajr', 'Fajr'], ['sunrise', 'Sunrise'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
  return `${compact ? '' : '<p class="muted" data-prayer-date></p>\n<p data-prayer-countdown></p>'}
<div class="skeleton" data-prayer-skeleton><p class="loading-text">Loading prayer times…</p><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line"></div></div>
<p class="notice" data-prayer-state role="status" hidden></p>
<div class="table-wrap"><table class="prayer-table" data-prayer-table>
<thead><tr><th scope="col">Prayer</th><th scope="col">Adhan</th><th scope="col">Iqamah</th></tr></thead>
<tbody>${rows.map(([k, n]) => `<tr data-prayer-row="${k}"><th scope="row">${n}</th><td><span data-tic-adhan="${k}"></span></td><td>${k === 'sunrise' ? '—' : `<span data-iqamah-time="${k}"></span>`}</td></tr>`).join('\n')}</tbody>
</table></div>
${compact ? '' : '<p class="muted" data-prayer-asof></p>'}
<noscript><p class="notice">Live prayer times need JavaScript. Call the office on ${esc(site.phoneDisplay)} for today's times.</p></noscript>`;
}
function jumuahBlock() {
  return `<div class="card-grid">${(site.jumuah || []).map((j) => `<article class="card">
<p class="card__eyebrow">Every Friday</p><h3 class="card__title">${esc(j.name)}</h3>
<p class="card__meta">${esc(j.speaker)}</p>
<dl class="fact-list"><div><dt>Khutbah</dt><dd>${esc(j.khutbah)}</dd></div><div><dt>Iqamah</dt><dd>${esc(j.iqamah)}</dd></div></dl>
${has(j.description) ? `<p class="card__body">${esc(pub(j.description))}</p>` : ''}</article>`).join('')}</div>`;
}

/* ---------------- cards ---------------- */
const programCard = (route, p, opts={}) => `<article class="card program-card" data-filter-item="${esc(slugify(p.group))}" data-filter-category="${esc(slugify(p.group))}">
<a class="card-media-link" href="${url(route, 'programs/' + p.slug)}" tabindex="-1" aria-hidden="true">${programMedia(p, '', opts)}</a>
<div class="card__body-wrap">
${has(p.days) || has(p.label) ? `<p><span class="card__pill">Program · ${esc(pub(p.days || p.label))}</span></p>` : '<p><span class="card__pill">Program</span></p>'}
<h3 class="card__title"><a href="${url(route, 'programs/' + p.slug)}">${esc(p.name)}</a></h3>
${has(p.details) ? `<p class="card__meta">${esc(pub(p.details))}</p>` : ''}
${has(p.description) ? `<p class="card__body">${esc(pub(p.description))}</p>` : ''}
<p class="card__cta"><a class="button button--card" href="${url(route, 'programs/' + p.slug)}">Program details</a></p></div></article>`;

const isFuture = (e) => isoDay(e.date) >= todayTO;
const eventKind = (e) => humanLabel(e.kind);
const videoType = (v) => ({ khutbah: 'Khutbah', video: 'Video', recitation: 'Recitation' })[String(v.type || '').toLowerCase()] || humanLabel(v.type);
const eventCard = (route, e) => { const d = isoDay(e.date); const [y,m,day] = d.split('-').map(Number);
  const mon = new Intl.DateTimeFormat('en-CA',{timeZone:'UTC',month:'short'}).format(new Date(Date.UTC(y,m-1,day)));
  const chip = `<p class="date-chip" aria-hidden="true"><strong>${day}</strong><span>${esc(mon)} ${y}</span></p>`;
  const media = e.poster ? posterMedia(e, '', { overlay: chip })
    : `<div class="card-media card-media--branded" data-tone="${tone(e.slug)}" role="img" aria-label="${esc(e.name)} event artwork">
<img class="branded__mark" src="${ASSETS.mark}" alt="" width="48" height="48" loading="lazy">
<p class="branded__arabic" lang="ar" dir="rtl" aria-hidden="true">أهلاً</p>
${chip}</div>`;
  return `<article class="card event-card" data-filter-item="${esc(slugify(e.kind))}" data-filter-category="${esc(slugify(e.kind))}" data-date="${esc(d)}">
${media}
<div class="card__body-wrap">
<p><span class="card__pill">Event${e.kind ? ' · ' + esc(eventKind(e)) : ''}${isFuture(e) ? '' : ' · Past'}</span></p>
<h3 class="card__title"><a href="${url(route, 'events/' + e.slug)}">${esc(e.name)}</a></h3>
<p class="card__meta"><time datetime="${esc(d)}">${esc(fmtDate(e.date))}</time>${has(e.time) ? ' · ' + esc(pub(e.time)) : ''}${has(e.location) ? '<br>' + esc(pub(e.location)) : ''}</p>
${has(e.summary) ? `<p class="card__body">${esc(pub(e.summary))}</p>` : ''}
${isFuture(e) && has(e.status) ? `<p><span class="tag">${esc(pub(e.status))}</span></p>` : ''}
<p class="card__cta"><a class="button button--card" href="${url(route, 'events/' + e.slug)}">Event details</a></p></div></article>`; };

const announcementCard = (route, a) => `<article class="card announcement-card" data-filter-item="${esc(slugify(a.category))}" data-filter-category="${esc(slugify(a.category))}">
<div class="card__body-wrap">
<p><span class="card__pill${/urgent/i.test(a.category||'') ? ' card__pill--urgent' : ''}">${esc(a.homepageTag && route === '' ? a.homepageTag : a.category || 'Announcement')}${a.pinned ? ' · Pinned' : ''}</span></p>
<h3 class="card__title"><a href="${url(route, 'announcements/' + a.slug)}">${esc(a.name)}</a></h3>
<p class="card__meta"><time datetime="${esc(isoDay(a.postedOn))}">${esc(fmtDate(a.postedOn))}</time></p>
${has(a.excerpt) ? `<p class="card__body">${esc(pub(a.excerpt))}</p>` : ''}
<p class="card__cta"><a class="button button--card" href="${url(route, 'announcements/' + a.slug)}">Read announcement</a></p></div></article>`;

const isShort = (v) => /short|portrait/i.test([v.badge, v.meta].filter(Boolean).join(' '));
const videoMedia = (v, cls='') => thumb(v) ? `<a class="card-media card-media--video${isShort(v) ? ' card-media--short' : ''} ${cls}" href="${esc(v.url)}" rel="noopener" aria-label="Watch on YouTube: ${esc(v.title)}">
${isShort(v) ? `<img class="card-media__blur" src="${thumb(v)}" alt="" aria-hidden="true" loading="lazy">` : ''}<img class="${isShort(v) ? 'card-media__poster' : 'card-media__thumb'}" src="${thumb(v)}" alt="" width="${isShort(v) ? 720 : 1280}" height="${isShort(v) ? 1280 : 720}" loading="lazy">
<span class="play-chip">${ICONS.play}</span>${v.badge ? `<span class="video-badge">${esc(v.badge)}</span>` : ''}</a>` : '';
const videoCard = (route, v) => `<article class="card video-card" data-filter-item="${esc(slugify(v.type))}" data-filter-category="${esc(slugify(v.type))}">
${videoMedia(v)}
<div class="card__body-wrap">
<p><span class="card__pill">${esc([videoType(v), v.badge].filter(Boolean).join(' · ') || 'Video')}</span></p>
<h3 class="card__title"><a href="${url(route, 'khutbahs/' + v.slug)}">${esc(v.title)}</a></h3>
${has(v.speaker) ? `<p class="card__meta">${esc(pub(v.speaker))}</p>` : ''}
${has(v.description) ? `<p class="card__body">${esc(pub(v.description))}</p>` : ''}
<p class="card__cta"><a class="button button--card" href="${esc(v.url)}" rel="noopener">Watch on YouTube</a></p></div></article>`;

function filterBar(values, param) {
  return `<div class="filter-bar" role="group" aria-label="Filter" data-filter-param="${esc(param)}">
<button type="button" class="filter-chip" data-filter-value="all" aria-pressed="true">All</button>
${values.map((v) => `<button type="button" class="filter-chip" data-filter-value="${esc(slugify(v))}" aria-pressed="false">${esc(v)}</button>`).join('')}
</div>`;
}


/* Home front door: compact rows and tiles, not full card stacks. The full
   content lives on its own page, one tap away in the top buttons. */
const arrow = '<svg class="home-arrow" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 5l7 7-7 7"/></svg>';
const homeProgram = (route, p) => `<a class="home-program" href="${url(route, 'programs/' + p.slug)}">
${programMedia(p, 'home-program__media', { eager: true })}
<span class="home-program__text">${has(p.days) ? `<span class="home-program__day">${esc(pub(p.days))}</span>` : ''}
<strong>${esc(p.name)}</strong>${has(p.details) ? `<span class="home-program__meta">${esc(pub(p.details))}</span>` : ''}</span>${arrow}</a>`;
const exploreTile = (route, target, label, sub) => `<a class="explore-tile" href="${url(route, target)}">
<span><strong>${esc(label)}</strong><span>${esc(sub)}</span></span>${arrow}</a>`;
function loanStrip(route) {
  const L = site.loan || {};
  const lent = Number(L.lent) || 0, repaid = Number(L.repaid) || 0, due = Number(L.due) || 0;
  const pct = lent ? (repaid / lent * 100).toFixed(1) : '0.0';
  return `<div class="loan-strip"><div data-loan-src="1" data-lent="${lent}" data-repaid="${repaid}" data-due="${due}" data-due-label="${esc(L.dueLabel || '')}" data-due-month="${esc(L.dueMonth || '')}" data-asof="${esc(L.asOf || '')}" hidden></div>
<div class="loan-strip__text"><p class="eyebrow">The community loan</p>
<h2>More than 400 families. No bank loan, no interest.</h2>
<p><span data-loan="repaid-long">${moneyLong(repaid)}</span> of <span data-loan="lent-long">${moneyLong(lent)}</span> repaid · <span data-loan="due">${moneyLong(due)}</span> due <span data-loan="due-month">${esc(L.dueMonth || '')}</span> · figures as of <span data-loan="asof">${esc(L.asOf || '')}</span></p></div>
<p class="loan-strip__pct"><span data-loan="percent">${pct}%</span><span>repaid</span></p>
<div class="progress"><div class="progress__bar" id="repaid-progress" data-loan-bar style="width:${pct}%"></div></div>
<p class="cluster loan-strip__actions"><a class="button button--donate" href="${url(route, 'donations')}">Donate</a> <a class="button button--glass" href="${url(route, 'community-loan')}">How the loan works</a></p></div>`;
}

/* ---------------- loan ---------------- */
function loanBlock(route, full = false) {
  const L = site.loan || {};
  const lent = Number(L.lent) || 0, repaid = Number(L.repaid) || 0, due = Number(L.due) || 0;
  const outstanding = lent - repaid, pct = lent ? (repaid / lent * 100).toFixed(1) : '0.0';
  return `<div class="loan-inner"><div data-loan-src="1" data-lent="${lent}" data-repaid="${repaid}" data-due="${due}" data-due-label="${esc(L.dueLabel || '')}" data-due-month="${esc(L.dueMonth || '')}" data-asof="${esc(L.asOf || '')}" hidden></div>
<div class="stats-grid">
<div class="stat"><p class="stat__value" data-loan="lent-long">${moneyLong(lent)}</p><p class="stat__label">Originally lent</p></div>
<div class="stat"><p class="stat__value" data-loan="repaid-long">${moneyLong(repaid)}</p><p class="stat__label">Repaid so far</p></div>
<div class="stat"><p class="stat__value" data-loan="outstanding-long">${moneyLong(outstanding)}</p><p class="stat__label">Still outstanding</p></div>
<div class="stat"><p class="stat__value" data-loan="due">${moneyLong(due)}</p><p class="stat__label">Due <span data-loan="due-month">${esc(L.dueMonth || '')}</span></p></div>
</div>
<div class="progress"><div class="progress__bar" id="repaid-progress" data-loan-bar style="width:${pct}%"></div></div>
<p class="muted"><span data-loan="percent">${pct}%</span> repaid as of <span data-loan="asof">${esc(L.asOf || '')}</span>.</p>
${full ? '' : `<p class="card__cta"><a class="button button--card" href="${url(route, 'community-loan')}">How the loan works</a></p>`}</div>`;
}

/* ---------------- form field helpers ---------------- */
function field(id, label, input, { hint = '', full = false } = {}) {
  const req = /\brequired\b/.test(input);
  return `<div class="field${full ? ' field--full' : ''}"><label class="field__label" for="${id}">${esc(label)}${req ? ' <span class="required-mark" aria-hidden="true">*</span>' : ''}</label>${input}
${hint ? `<p class="field__hint" id="${id}-hint">${esc(hint)}</p>` : ''}<p class="field__error" data-field-error hidden></p></div>`;
}
const input = (id, name, type = 'text', attrs = '') => `<input id="${id}" name="${name}" type="${type}" ${attrs}>`;
const select = (id, name, options, attrs = '') => `<select id="${id}" name="${name}" ${attrs}><option value="">Select one</option>${options.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
const check = (name, label, attrs = '') => `<label class="choice"><input type="checkbox" name="${name}" value="Yes" ${attrs}> <span>${esc(label)}</span></label>`;

/* ================= build ================= */
const cname = existsSync(join(OUT, 'CNAME')) ? readFileSync(join(OUT, 'CNAME'), 'utf8') : null; // GitHub Pages custom domain survives rebuilds
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
if (cname) writeFileSync(join(OUT, 'CNAME'), cname);

const sortedAnn = [...announcements].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || isoDay(b.postedOn).localeCompare(isoDay(a.postedOn)));
const sortedEvents = [...events].sort((a, b) => isoDay(b.date).localeCompare(isoDay(a.date)));
const upcoming = sortedEvents.filter(isFuture).reverse();
const past = sortedEvents.filter((e) => !isFuture(e));

/* ---- Home ---- */
{
  const r = '';
  const featured = (programs.filter((p) => p.featured).length ? programs.filter((p) => p.featured) : programs).slice(0, 3);
  const homeAnn = sortedAnn.filter((a) => a.showOnHomepage);
  addPage(r, 'Toronto Islamic Centre | Masjid at Yonge & Bloor',
    "Five daily prayers, Qur'an classes, youth programs and community events at 817 Yonge St. A masjid built by the community, owned by the community.",
`<section class="hero-sky" data-phase="night" data-sky="dark">
<div class="hero-sky__gradient hero-sky__gradient--a" aria-hidden="true"></div>
<div class="hero-sky__gradient hero-sky__gradient--b" aria-hidden="true"></div>
<div class="hero-sky__lattice" aria-hidden="true"></div>
<div class="hero-sky__stars" aria-hidden="true"></div>
<div class="hero-sky__sun" aria-hidden="true"></div>
<div class="hero-sky__moon" aria-hidden="true"></div>
<div class="hero-sky__content">
<p class="basmala arabic" lang="ar" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
<h1 data-prayer-headline aria-live="polite" aria-atomic="true">A masjid built by the community, owned by the community</h1>
<p class="hero-headline-source" data-prayer-headline-source></p>
<p class="lead">Five daily prayers, Qur'an classes, youth programs and open doors at Yonge &amp; Bloor.</p>
<div class="hero-prayer prayer-card" data-hero-card>
<div class="skeleton" data-hero-skeleton><p class="loading-text">Loading prayer times…</p><div class="skeleton-line"></div></div>
<p class="hero-prayer__main"><span class="prayer-card__label">Next prayer</span> <strong class="prayer-card__name" data-hero-next-name></strong> <span class="prayer-card__time" data-hero-next-time></span></p>
<p class="prayer-card__meta"><span data-hero-next-label></span> <span data-hero-countdown></span> <span data-hero-now></span></p>
<p class="prayer-card__state" data-hero-state role="status" hidden></p>
<p class="hero-prayer__jumuah">Jumu'ah khutbah ${(site.jumuah || []).map((j) => esc(j.khutbah)).join(' &amp; ')} · <span data-hero-date></span></p>
<p class="prayer-card__meta" data-hero-adhan hidden></p><p class="prayer-card__meta" data-hero-asof hidden></p>
</div>
<p class="hero-actions cluster"><a class="button button--glass" href="${url(r, 'prayer')}">Prayer times</a> <a class="button button--glass" href="${url(r, 'programs')}">Programs &amp; Events</a></p>
</div></section>
<section class="prayer-overlap"><div class="container"><div class="prayer-panel">
${heading('Prayer', "Today's prayer times")}${prayerTable()}
<div class="jumuah-band"><strong>Jumu'ah, every Friday</strong>${(site.jumuah||[]).map((j)=>`<span>${esc(j.name)}: khutbah ${esc(j.khutbah)} · iqamah ${esc(j.iqamah)}</span>`).join('')}</div>
<p class="card__cta"><a class="button button--card" href="${url(r, 'prayer')}">Prayer times</a></p>
</div></div></section>
${section(`${heading('Programs', 'Programs this season')}<div class="home-programs">${featured.map((p) => homeProgram(r, p)).join('')}</div><p class="home-more"><a class="button button--card" href="${url(r, 'programs')}">All programs</a></p>`, 'section--home')}
<section class="section section--deep section--loan-strip"><div class="container">${loanStrip(r)}</div></section>
${section(`${heading('Explore', 'Everything else, one tap away')}
<a class="home-visit" href="${url(r, 'contact')}"><img src="${ASSETS.masjid}" alt="817 Yonge Street, bought outright in 2019" width="1200" height="900" loading="lazy"><span class="photo-caption">Visit · 817 Yonge St, Yonge &amp; Bloor</span></a>
<div class="explore-tiles">
${exploreTile(r, 'events', 'Events', upcoming.length ? 'Coming up at the centre' : 'Recent events and open houses')}
${exploreTile(r, 'announcements', 'Announcements', homeAnn[0] ? homeAnn[0].name : 'News from the centre')}
${exploreTile(r, 'khutbahs', 'Khutbahs & videos', 'Talks and recitations')}
${exploreTile(r, 'volunteer', 'Volunteer', 'Show up for the masjid')}
${exploreTile(r, 'order-free-quran', "Free Qur'an", 'Order a copy, no cost')}
${exploreTile(r, 'about', 'About', 'The centre and its story')}
</div>`, 'section--home')}`,
    { type: 'Home' });
}

/* ---- Programs & Events: ONE unified feed ----
   User corrections Dec 10 2026: "Programs and event is one", then
   "Not separate". No tabs, no sections: upcoming events first (when
   real ones exist), then every program, past events last, each card
   labelled Program or Event. One filter row over the whole feed.
   /programs/ and /events/ ship this same page; details unchanged. */
function combinedPage(r, opts = {}) {
  const cats = [...new Set([...programs.map((p) => p.group),
    ...events.map((e) => eventKind(e))].filter(Boolean))];
  const feed = [...upcoming.map((e) => eventCard(r, e)),
    ...programs.map((p) => programCard(r, p)),
    ...past.map((e) => eventCard(r, e))];
  addPage(r, 'Programs & Events | Toronto Islamic Centre',
    'Weekly circles, Qur\'an classes for every age, open houses and community events at the Toronto Islamic Centre.',
    pageHero(r, 'Programs & Events', 'What is on at the centre', 'Classes, circles and services for every age, plus open houses and community events — all in one place.', [{ label: 'Programs & Events' }])
    + section(`<h2 class="visually-hidden">All programs and events</h2>
${upcoming.length ? '' : '<p class="muted">No upcoming events are listed right now. Recent events are at the end of this list, marked Past.</p>'}
<div data-filter-group="category">${filterBar(cats, 'category')}
<div class="card-grid card-grid--3">${feed.join('\n')}</div>
<p class="empty-state" data-filter-empty hidden>Nothing in this group yet.</p></div>
<hr class="divider"><p><span data-prayer-loading>Loading prayer times…</span> <span data-hero-next-name></span> <span data-hero-next-time></span> · <a class="text-link" href="${url(r, 'prayer')}">Prayer times</a></p>`),
    { type: 'Programs & Events', ...opts });
}
{
  combinedPage('programs');
  for (const p of programs) {
    const d = 'programs/' + p.slug;
    /* label is a card pill, not always an audience ("Weekday mornings",
       "Same-day", "Ramadan"): only a real audience is shown as one. */
    const audience = /^(ages|sisters|brothers)\b/i.test(pub(p.label)) ? pub(p.label).replace(/\s*·\s*Free$/i, '') : '';
    const facts = [['Teacher', has(p.teacher)], ['Days', has(p.days)], ['Times', has(p.times)], ['Who it is for', audience]].filter(([, v]) => v);
    const phoneLink = `<a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a>`;
    const emailLink = `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`;
    /* Services are not classes: no generic Registration heading, and a
       janazah never gets told to call during office hours. */
    const service = {
      'nikah-and-marriage': ['Booking a nikah', `Call the office on ${phoneLink} or email ${emailLink} to arrange a meeting with the imam. Office hours are ${esc(site.officeHours)}.`],
      'janazah': ['Arranging a janazah', `Call ${phoneLink} immediately — do not wait for office hours, and do not use an online form.`],
      'zakat-clinic': ['Using the Zakat clinic', `The clinic runs on Ramadan weekends. Call the office on ${phoneLink} during office hours, ${esc(site.officeHours)}, for the current clinic times.`],
      'family-counselling': ['Making an appointment', `Call the office on ${phoneLink} or email ${emailLink} to arrange a session. Enquiries are confidential.`],
    }[p.slug];
    addPage(d, `${p.name} | Toronto Islamic Centre`, pub(p.description) || `${p.name} at the Toronto Islamic Centre.`,
      pageHero(d, p.group || 'Program', p.name, has(p.details) ? pub(p.details) : '', [{ label: 'Programs', route: 'programs' }, { label: p.name }])
      + section(`<div class="detail-layout"><div class="prose stack">${programMedia(p, 'card-media--detail', { eager: true })}
${has(p.description) ? `<p class="lead">${esc(pub(p.description))}</p>` : ''}
${service ? `<h2>${esc(service[0])}</h2><p>${service[1]}</p>` : `<h2>Registration</h2>
<p>Ask at the desk after any prayer, or call the office on ${phoneLink} during office hours, ${esc(site.officeHours)}.${p.slug === 'weekend-school' ? ' Weekend School registration is also taken at the weekend school office.' : ''}</p>
<h2>Getting in touch</h2>
<p>Call the office on ${phoneLink}, email ${emailLink}, or ask at the desk after any prayer.</p>`}
<p class="cluster">${p.slug === 'janazah' ? `<a class="button button--primary" href="${esc(site.phoneHref)}">Call ${esc(site.phoneDisplay)}</a>` : `<a class="button button--primary" href="${url(d, 'contact')}">Contact the office</a>`} <a class="button button--ghost" href="${url(d, 'programs')}">All programs</a></p>
</div><aside class="detail-aside"><h2>At a glance</h2>
<dl class="fact-list">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
<div><dt>Where</dt><dd>${esc(site.address.full)}</dd></div></dl></aside></div>`),
      { type: 'Program' });
  }
}

/* ---- Events ---- */
function eventForm(e) {
  const full = (e.capacity && e.registered >= e.capacity) || /full/i.test(e.status || '');
  /* Past is past — never "registration closed" for a no-booking event. */
  if (!isFuture(e)) return `<div class="notice"><h2>This event has taken place</h2>${has(e.registrationNote) ? `<p>${esc(pub(e.registrationNote))}</p>` : ''}</div>`;
  if (full) return `<h2>Join the waitlist</h2><p>This event is full.${FORMS_CONNECTED ? ' Leave your email and we will tell you if a place opens up.' : ''}</p>
${formNotice('event-waitlist-notice')}
<form class="form" method="post" data-tic-form="event-waitlist" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<input type="hidden" name="Event" value="${esc(e.name)}"><input type="hidden" name="Next-Event" value="">
<div class="form-grid">${field('waitlist-email', 'Email', input('waitlist-email', 'Email', 'email', 'required autocomplete="email"'))}</div>
${check('Register-Early', 'Let me know about the next one too')}
${honeypot()}${submitButton('Join the waitlist', 'event-waitlist-notice')}${formStatus()}</form>`;
  if (!e.formEnabled) return `<div class="notice"><h2>Registration</h2><p>${has(e.registrationNote) ? esc(pub(e.registrationNote)) : 'No registration form is open for this event. Call the office on ' + esc(site.phoneDisplay) + ' with any questions.'}</p></div>`;
  return `<h2>Register</h2>${has(e.registrationNote) ? `<p>${esc(pub(e.registrationNote))}</p>` : ''}
${formNotice('event-registration-notice')}
<form class="form" method="post" data-tic-form="event-registration" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<input type="hidden" name="Event" value="${esc(e.name)}">
<div class="form-grid">
${field('reg-first', 'First name', input('reg-first', 'First-Name', 'text', 'required autocomplete="given-name"'))}
${field('reg-last', 'Last name', input('reg-last', 'Last-Name', 'text', 'required autocomplete="family-name"'))}
${field('reg-email', 'Email', input('reg-email', 'Email', 'email', 'required autocomplete="email"'))}
${field('reg-phone', 'Phone', input('reg-phone', 'Phone', 'tel', 'required autocomplete="tel"'), { hint: 'So we can reach you about changes.' })}
${field('reg-guests', 'Guests', input('reg-guests', 'Guests', 'number', 'required min="1" step="1" value="1"'), { hint: 'Number of people coming, including you.' })}
</div>
${check('Newsletter', 'Send me the weekly bulletin')}
${honeypot()}${submitButton('Register', 'event-registration-notice')}${formStatus()}</form>`;
}
{
  /* Same feed, second route (the user's one item): kept for old links,
     but out of search and the sitemap, canonical to /programs/ at launch. */
  combinedPage('events', { canonicalRoute: 'programs', search: false, sitemap: false });
  for (const e of events) {
    const d = 'events/' + e.slug;
    const facts = [['Date', fmtDate(e.date)], ['Time', has(e.time)], ['Location', has(e.location)], ['Type', e.kind ? eventKind(e) + ' event' : ''],
      ['Status', isFuture(e) ? has(e.status) : 'Past event'], ['Arrival', has(e.arrivalNote)]].filter(([, v]) => v);
    addPage(d, `${e.name} | Toronto Islamic Centre`, pub(e.summary) || `${e.name} at the Toronto Islamic Centre.`,
      pageHero(d, eventKind(e) || 'Event', e.name, has(e.summary) ? pub(e.summary) : '', [{ label: 'Events', route: 'events' }, { label: e.name }])
      + section(`<div class="detail-layout"><div class="prose stack">
${e.poster ? posterMedia(e, 'card-media--detail', { eager: true }) : ''}
${has(e.details) ? `<p>${esc(pub(e.details))}</p>` : ''}
${eventForm(e)}
<p><a class="text-link" href="${url(d, 'events')}">All events</a></p>
</div><aside class="detail-aside"><h2>At a glance</h2><dl class="fact-list">
${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></aside></div>`),
      { type: 'Event' });
  }
}

/* ---- Volunteer ---- */
{
  const r = 'volunteer';
  const areas = [['Weekend-school', 'Weekend school'], ['Library', 'Library'], ['Kitchen-iftar', 'Kitchen & iftar'], ['Youth-programs', 'Youth programs'], ['Parking-safety', 'Parking & safety'], ['Maintenance', 'Maintenance']];
  const when = [['Weekday-mornings', 'Weekday mornings'], ['Weekday-evenings', 'Weekday evenings'], ['Friday', 'Friday'], ['Saturday', 'Saturday'], ['Sunday', 'Sunday'], ['Ramadan-only', 'Ramadan only']];
  addPage(r, 'Volunteer | Toronto Islamic Centre', 'Volunteer at the Toronto Islamic Centre — kitchen, library, parking, youth programs and more.',
    pageHero(r, 'Volunteer sign up', 'The masjid runs on people who show up', 'Around ninety volunteers keep the musallah, the kitchen, the library and the washroom working. The areas that need people, and the times, are below.', [{ label: 'Volunteer' }])
    + section(`${photoFrame(ASSETS.volunteers, 'Volunteers at work at the Toronto Islamic Centre', 'Around ninety volunteers keep the masjid running', 'photo-frame--wide')}<div class="detail-layout"><div>
${formNotice('volunteer-form-notice')}
<form class="form" method="post" data-tic-form="volunteer" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<fieldset class="form-section"><legend>Where you would like to help</legend>
<div class="checkbox-grid">${areas.map(([n, l]) => check(n, l)).join('')}</div></fieldset>
<fieldset class="form-section"><legend>When you can help</legend>
<div class="checkbox-grid">${when.map(([n, l]) => check(n, l)).join('')}</div></fieldset>
<fieldset class="form-section"><legend>About you</legend>
<fieldset class="field"><legend class="field__label">Are you a brother or a sister? <span class="required-mark" aria-hidden="true">*</span></legend>
<div class="checkbox-grid">
<label class="choice"><input type="radio" name="Gender" value="Brother" required> <span>Brother</span></label>
<label class="choice"><input type="radio" name="Gender" value="Sister" required> <span>Sister</span></label></div>
<p class="field__error" data-field-error hidden></p></fieldset>
<div class="form-grid">
${field('vol-name', 'Full name', input('vol-name', 'Full-name', 'text', 'required autocomplete="name" placeholder="Your name"'))}
${field('vol-email', 'Email', input('vol-email', 'Email', 'email', 'required autocomplete="email" placeholder="you@example.com"'))}
${field('vol-phone', 'Phone (optional)', input('vol-phone', 'Phone', 'tel', 'autocomplete="tel"'))}
${field('vol-dob', 'Date of birth', input('vol-dob', 'Date-of-birth', 'date', 'required autocomplete="bday"'))}
${field('vol-age', 'Age group', select('vol-age', 'Age-group', ['18 and over', '14 to 17', 'Under 14'], 'required'))}
${field('vol-address', 'Home address', input('vol-address', 'Address', 'text', 'required autocomplete="street-address"'))}
${field('vol-emergency-name', 'Emergency contact name', input('vol-emergency-name', 'Emergency-contact-name', 'text', 'required placeholder="Full name of someone we can call"'))}
${field('vol-emergency-phone', 'Emergency contact phone', input('vol-emergency-phone', 'Emergency-contact-phone', 'tel', 'required'))}
</div></fieldset>
<fieldset class="form-section"><legend>Availability and skills</legend><div class="form-grid">
${field('vol-frequency', 'How often can you help? (optional)', select('vol-frequency', 'Frequency', ['Weekly', 'Every two weeks', 'Monthly', 'Occasionally']))}
${field('vol-availability', 'Availability notes (optional)', input('vol-availability', 'Availability-notes', 'text', 'placeholder="e.g. weekday evenings after 6 pm, two Saturdays a month"'))}
${field('vol-skills', 'Skills and experience (optional)', '<textarea id="vol-skills" name="Skills" rows="4" placeholder="Languages you speak, first aid training, previous volunteering, professional skills."></textarea>', { full: true })}
</div></fieldset>
<fieldset class="form-section"><legend>Anything else and consent</legend><div class="form-grid">
${field('vol-notes', 'Anything we should know (optional)', '<textarea id="vol-notes" name="Notes" rows="4" maxlength="5000" placeholder="Anything else that would help us place you."></textarea>', { full: true })}
</div>
<p><label class="choice"><input type="checkbox" name="Police-check" value="Acknowledged" required> <span>I understand that roles working with children or youth require a current police vulnerable sector check, arranged by the centre at no cost.</span></label></p>
<p><label class="choice"><input type="checkbox" name="Privacy-consent" value="Yes" required> <span>I consent to the Toronto Islamic Centre storing the details I submit to arrange my volunteering, and understand they will not be shared outside the centre.</span></label></p>
</fieldset>
${honeypot()}
${submitButton('Submit registration', 'volunteer-form-notice')}
${formStatus()}
<p><a class="text-link" href="${url(r, 'contact')}">Ask a question first</a></p>
</form></div>
<aside class="detail-aside"><h2>Before your first shift</h2>
<p>Your first shift is a shadow shift. Nobody is left on their own.</p>
<p>Questions first? Call the office on <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> or email <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.</p></aside>
</div>`), { type: 'Page' });
}

/* ---- Donations ---- */
{
  const r = 'donations';
  addPage(r, 'Donate | Toronto Islamic Centre', 'Give to the Toronto Islamic Centre. Registered charity ' + site.charityNumber + '. Tax receipts for every gift.',
    pageHero(r, 'Donate', 'Your gift keeps the doors open', 'Every donation receives an official tax receipt.', [{ label: 'Donate' }])
    + section(`<div class="prose stack">
${photoFrame(ASSETS.masjid, '817 Yonge Street, bought outright in 2019', '817 Yonge St — owned by the community', 'photo-frame--wide')}
<p class="lead">Registered charity — ${esc(site.charityNumber)}. Tax receipts for every gift.</p>
<p><a class="button button--donate" href="${esc(site.external?.donorChoice || '')}" rel="noopener">Give online through DonorChoice</a></p>
<p class="muted">Online giving is handled by DonorChoice, the centre's donation provider. The link opens their page for the Toronto Islamic Centre.</p>
<h2>Other ways to give</h2>
<div class="card-grid card-grid--3">
<article class="card"><h3 class="card__title">In person</h3><p class="card__body">Cash, cheque or card at the front desk, ${esc(site.officeHours)}. A receipt is issued on the spot.</p></article>
<article class="card"><h3 class="card__title">By cheque</h3><p class="card__body">Payable to Toronto Islamic Centre, ${esc(site.address.full)}. If the gift is for a particular purpose, note it on the memo line.</p></article>
<article class="card"><h3 class="card__title">Community loan</h3><p class="card__body">Repay a Qard Hasan — families who lent to the building fund can be repaid or convert their loan to a donation.</p><p><a class="card__link" href="${url(r, 'community-loan')}">About the loan</a></p></article>
</div>
<p>Questions about a receipt? Call or email the office: <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a>, <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.</p>
<p><a class="text-link" href="${url(r, 'about')}">About the centre and its audited statements</a></p>
</div>`));
}

/* ---- Prayer ---- */
{
  const r = 'prayer';
  addPage(r, 'Prayer times | Toronto Islamic Centre', 'Adhan times at 817 Yonge Street, Toronto, with iqamah when the centre has published it.',
    pageHero(r, 'Prayer', 'Prayer times today', 'Adhan at 817 Yonge Street, with iqamah when the centre has published it.', [{ label: 'Prayer times' }])
    + section(prayerTable())
    + section(`${heading('Jumu\'ah', "Jumu'ah, every Friday")}${jumuahBlock()}`, 'section--cream')
    + section(`<div class="monthly-download"><div><p class="eyebrow">This month</p><h2>The whole month, one page</h2>
<p class="muted" data-monthly-download-status role="status" aria-live="polite">Loading this month's prayer times…</p></div>
<button class="button button--primary monthly-download__button" type="button" data-monthly-download disabled><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 21h16"/></svg>Download monthly timetable</button></div>
<noscript><p class="notice">The monthly timetable download needs JavaScript. Call the office on ${esc(site.phoneDisplay)} for this month's times.</p></noscript>`)
    + section(`<div class="container--narrow"><h2>Prayer-time change emails</h2>
${formNotice('prayer-notification-notice')}
<form class="form" method="post" data-tic-form="prayer-notification" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
${field('prayer-notify-email', 'Email address', input('prayer-notify-email', 'Email', 'email', 'required autocomplete="email"'))}
${honeypot()}${submitButton('Notify me', 'prayer-notification-notice')}${formStatus()}</form></div>`, 'section--green'));
}

/* ---- Display (musallah TV) ---- */
{
  const r = 'display';
  const pinned = sortedAnn[0];
  addPage(r, 'Masjid Display | Toronto Islamic Centre', 'Live prayer display for the musallah.',
`<section class="display-page"><div class="display-shell"><h1 class="visually-hidden">Masjid display</h1><img class="display-logo" src="${ASSETS.logoWhite}" alt="${esc(site.name)}" width="260" height="56">
<p class="display-clock" data-display-clock></p>
<p data-display-date></p>
<p class="display-next" data-prayer-countdown></p>
<div class="display-grid"><div>${prayerTable({ compact: true })}</div>
<aside><h2>Jumu'ah</h2>${(site.jumuah || []).map((j) => `<p>${esc(j.name)}<br>Khutbah ${esc(j.khutbah)} · Iqamah ${esc(j.iqamah)}</p>`).join('')}</aside>
<aside><h2>Coming up</h2>
${pinned ? `<p class="lead">${esc(pinned.name)}</p><p>${esc(pub(pinned.excerpt))}</p>` : '<p>Alhamdulillah after thanking Allah and with your beautiful efforts, we can say TIC is a permanent masjid for everyone.</p>'}
<p><img class="display-qr" src="${ASSETS.qr}" alt="QR code for torontoislamiccentre.com" width="160" height="160"></p><p>Prayer times, events and donations. Scan to visit.<br><strong>torontoislamiccentre.com</strong></p>
</aside></div>
<div class="display-controls"><button class="icon-button" type="button" data-fullscreen aria-label="Full screen"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5"/></svg></button></div>
</div></section>`, { bare: true, bodyClass: 'display-page', type: 'Display', search: false, sitemap: false });
}

/* ---- Announcements ---- */
{
  const r = 'announcements';
  /* Only categories that actually have announcements get a filter. */
  const cats = ['Prayer', 'Programs', 'Facility', 'Urgent'].filter((c) => announcements.some((a) => a.category === c))
    .concat([...new Set(announcements.map((a) => a.category).filter(Boolean))].filter((c) => !['Prayer', 'Programs', 'Facility', 'Urgent'].includes(c)));
  addPage(r, 'Announcements | Toronto Islamic Centre', 'The latest announcements from the Toronto Islamic Centre — prayer changes and program news.',
    pageHero(r, 'Announcements', 'Latest announcements', 'Prayer changes and program news from the centre, newest first.', [{ label: 'Announcements' }])
    + section(`<h2 class="visually-hidden">Announcements</h2><div data-filter-group="category">${filterBar(cats, 'category')}
<div class="card-grid card-grid--3">${sortedAnn.map((a) => announcementCard(r, a)).join('')}</div>
<p class="empty-state" data-filter-empty hidden>No announcements in this category.</p></div>`));
  for (const a of announcements) {
    const d = 'announcements/' + a.slug;
    addPage(d, `${a.name} | Toronto Islamic Centre`, pub(a.excerpt) || a.name,
      pageHero(d, a.category || 'Announcement', a.name, '', [{ label: 'Announcements', route: 'announcements' }, { label: a.name }])
      + section(`<div class="container--narrow prose stack">
<p class="muted"><time datetime="${esc(isoDay(a.postedOn))}">${esc(fmtDate(a.postedOn))}</time>${a.category ? ' · ' + esc(a.category) : ''}</p>
${has(a.body) ? pub(a.body).split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('') : `<p>${esc(pub(a.excerpt))}</p>`}
${a.ctaPath ? `<p><a class="button button--primary" href="${url(d, a.ctaPath)}">${esc(a.ctaLabel || 'Learn more')}</a></p>` : ''}
<p><a class="text-link" href="${url(d, 'announcements')}">All announcements</a></p></div>`),
      { type: 'Announcement' });
  }
}

/* ---- Community loan ---- */
{
  const r = 'community-loan';
  const L = site.loan || {};
  addPage(r, 'The community loan | Toronto Islamic Centre', 'We bought this building without interest. How the riba-free community loan worked, and what is still owed.',
    pageHero(r, 'The community loan', `We bought this building without interest. We still owe our neighbours ${moneyLong((Number(L.lent) || 0) - (Number(L.repaid) || 0))}.`, '', [{ label: 'Community loan' }])
    + section(`<div class="prose stack">
<p class="lead">In 2019 more than four hundred families lent the Toronto Islamic Centre ${moneyLong(Number(L.lent) || 0)} as qard hasan — a loan with no interest and no return. The masjid is repaying it, year by year. ${moneyLong(Number(L.due) || 0)} falls due in ${esc(L.dueMonth || '')}.</p>
${photoFrame(ASSETS.masjid, '817 Yonge Street, bought outright in 2019', '817 Yonge Street, bought outright in 2019', 'photo-frame--wide')}
${loanBlock(r, true)}
<h2>How a riba-free purchase actually worked</h2>
<ol class="steps">
<li class="step"><strong>Families pledged, not donated.</strong> Each lender signed a promissory note for a fixed amount, repayable on a published schedule. Nobody gave up ownership of their money.</li>
<li class="step"><strong>The masjid bought outright.</strong> With the full amount in hand there was no mortgage, no bank loan and no interest — the lenders were the families themselves, which was the condition the community set from the beginning.</li>
<li class="step"><strong>Repayment comes from giving.</strong> The online giving page is the centre's general one, not a loan-only campaign — if you want a gift directed to loan repayment, contact the office so it is recorded that way. When a note comes due, the money must be there.</li>
</ol>
<h2>Questions lenders ask</h2>
<h3>Can I be repaid early?</h3><p>Yes. Contact the finance committee and the request goes to the next board meeting.</p>
<h3>Can I convert my loan into a donation?</h3><p>Many have. A receipt is issued for the forgiven amount in the year you sign the waiver.</p>
<h3>Where are the audited statements?</h3><p>Audited statements are not posted online yet. Ask the office if you would like to see them.</p>
<blockquote class="quote"><p class="verse-quran arabic" lang="ar" dir="rtl">مَن ذَا الَّذِي يُقْرِضُ اللَّهَ قَرْضًا حَسَنًا</p>
<p>Who is it that will lend to Allah a goodly loan? <cite>Al-Baqarah 2:245</cite></p></blockquote>
<p class="cluster"><a class="button button--donate" href="${url(r, 'donations')}">Donate</a> <a class="button button--ghost" href="${url(r, 'contact')}">Talk to the finance committee</a></p>
</div>`));
}

/* ---- Free Qur'an ---- */
{
  const r = 'order-free-quran';
  addPage(r, "Order a free Qur'an | Toronto Islamic Centre", "Request a free English translation of the Qur'an through the Toronto Islamic Centre's order page.",
    pageHero(r, 'Free Qur\'an', 'Order a Free Qur\'an', "Request a free English translation through the centre's order page.", [{ label: 'Order a free Qur\'an' }])
    + section(`<div class="welcome-grid">${photoFrame(ASSETS.quran, "A free Qur'an translation at the Toronto Islamic Centre", 'Free English translation')}
<div class="prose stack"><h2>A gift, with no strings</h2>
<p>Orders are taken on the centre's order page. If you would rather pick up a copy or ask a question first, call the office on <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> or come by ${esc(site.address.full)}.</p>
<p><a class="button button--primary" href="${esc(site.external?.freeQuran || '')}" rel="noopener">Click to order</a></p>
</div></div>`));
}

/* ---- About ---- */
{
  const r = 'about';
  addPage(r, 'About | Toronto Islamic Centre', 'A masjid at Yonge & Bloor, built by the community and owned by the community.',
    pageHero(r, 'About', 'About the Toronto Islamic Centre', 'A masjid at Yonge & Bloor, built by the community and owned by the community.', [{ label: 'About' }])
    + section(`<div class="prose stack">
${photoFrame(ASSETS.masjid, '817 Yonge Street, bought outright in 2019', '817 Yonge St · downtown Toronto', 'photo-frame--wide')}
<h2>Who we are</h2>
<p>The Toronto Islamic Centre is a masjid at Yonge &amp; Bloor, in the heart of downtown Toronto — a masjid built by the community, owned by the community. Five daily prayers, Qur'an classes, youth programs, and open doors.</p>
<h2>How we got here</h2>
<p>In 2019 more than four hundred families lent the centre ${moneyLong(Number(site.loan?.lent) || 0)} as qard hasan — a loan with no interest and no return — so the masjid could buy its building at 817 Yonge Street outright, with no mortgage and no bank loan. The masjid is repaying that loan year by year, and today the building belongs to the community. <a href="${url(r, 'community-loan')}">How the loan works</a>.</p>
<h2>What we do</h2>
<ul><li>Daily prayers and Jumu'ah — two jama'ahs every Friday</li><li>Qur'an classes for every age</li><li>Weekend school for children</li><li>Youth programs</li><li>New Muslim support</li><li>Nikah, janazah, and family services</li><li>A library, a kitchen, and a hall open to the neighbourhood</li></ul>
<h2>Audited statements</h2>
<p>Audited statements are not posted online yet. Ask the office if you would like to see them.</p>
<h2>Visit us</h2>
<p>${esc(site.address.full)}<br>Office: ${esc(site.officeHours)}<br><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> · <a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>Registered charity ${esc(site.charityNumber)}.</p>
<p class="cluster"><a class="button button--donate" href="${url(r, 'donations')}">Donate</a> <a class="button button--secondary" href="${url(r, 'volunteer')}">Volunteer</a> <a class="button button--ghost" href="${url(r, 'contact')}">Contact us</a></p>
</div>`));
}

/* ---- Contact ---- */
{
  const r = 'contact';
  addPage(r, 'Contact | Toronto Islamic Centre', 'Contact the Toronto Islamic Centre, 817 Yonge St, Toronto.',
    pageHero(r, 'Contact', 'Contact us', 'Questions about a programme, a booking, a donation receipt, or anything else — call or email the office. For urgent matters, call.', [{ label: 'Contact' }])
    + section(`<div class="detail-layout"><div>
${formNotice('contact-form-notice')}
<form class="form" method="post" data-tic-form="contact" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate><div class="form-grid">
${field('contact-name', 'Name', input('contact-name', 'Name', 'text', 'required autocomplete="name"'))}
${field('contact-email', 'Email', input('contact-email', 'Email', 'email', 'required autocomplete="email"'))}
${field('contact-phone', 'Phone (optional)', input('contact-phone', 'Phone', 'tel', 'autocomplete="tel"'))}
${field('contact-subject', 'Subject (optional)', select('contact-subject', 'Subject', ['General question', 'Programme question', 'Donation or receipt', 'Hall booking', 'Something else']))}
${field('contact-message', 'Message', '<textarea id="contact-message" name="Message" rows="6" maxlength="5000" required></textarea>', { full: true })}
</div>${honeypot()}
${submitButton('Send message', 'contact-form-notice')}${formStatus()}</form>
</div><aside class="detail-aside"><h2>The centre</h2><dl class="fact-list">
<div><dt>Visit</dt><dd>${esc(site.address.full)}</dd></div>
<div><dt>Office hours</dt><dd>${esc(site.officeHours)}</dd></div>
<div><dt>Phone</dt><dd><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a></dd></div>
<div><dt>Email</dt><dd><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></dd></div></dl>
<p><a class="button button--secondary" href="${esc(DIRECTIONS_URL)}" rel="noopener">Directions to ${esc(site.address.street)}</a></p>
<div class="notice"><p><strong>For a janazah:</strong> call <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> immediately — do not wait for office hours or use the form.</p></div>
</aside></div>`), { sticky: false });
}

/* ---- Live stream + videos ---- */
{
  const r = 'live-stream';
  const ls = site.liveStream || {};
  addPage(r, 'Live stream | Toronto Islamic Centre', 'Jumu\'ah and selected programmes from the Toronto Islamic Centre on YouTube.',
    pageHero(r, 'Watch', ls.name || 'Live stream', has(ls.description) ? pub(ls.description) : '', [{ label: 'Live stream' }])
    + section(`<div class="prose stack">
${ls.isLive && ls.embedUrl
      ? `<p><span class="tag">Live now</span></p><p><a class="button button--primary" href="${esc(ls.embedUrl)}" rel="noopener">Watch the live stream</a></p>`
      : `<div class="notice"><p>Streams appear on the centre's YouTube channel when they are running — this page does not check whether one is live, so check the channel at Jumu'ah time.</p></div>`}
<p><a class="button button--primary" href="${esc(ls.channelUrl || site.social?.youtube || '')}" rel="noopener">Toronto Islamic Centre on YouTube</a></p>
<h2>Videos from the centre</h2>
<div class="card-grid card-grid--3">${videos.slice(0, 3).map((v) => videoCard(r, v)).join('')}</div>
<p><a class="text-link" href="${url(r, 'khutbahs')}">All khutbahs and videos</a></p>
</div>`));

  const k = 'khutbahs';
  const types = [...new Set(videos.map((v) => videoType(v)).filter(Boolean))];
  addPage(k, 'Khutbahs and videos | Toronto Islamic Centre', 'Talks and recitations recorded at the Toronto Islamic Centre.',
    pageHero(k, 'Watch', 'Khutbahs and videos', 'Talks and recitations recorded at the centre.', [{ label: 'Khutbahs and videos' }])
    + section(`<h2 class="visually-hidden">All khutbahs and videos</h2><div data-filter-group="type">${types.length > 1 ? filterBar(types, 'type') : ''}
<div class="card-grid card-grid--3">${videos.map((v) => videoCard(k, v)).join('')}</div>
<p class="empty-state" data-filter-empty hidden>Nothing in this group.</p></div>
<p><a class="text-link" href="${esc(site.social?.youtube || '')}" rel="noopener">More on YouTube</a></p>`));

  for (const v of videos) {
    const d = 'khutbahs/' + v.slug;
    addPage(d, `${v.title} | Toronto Islamic Centre`, pub(v.description) || v.title,
      pageHero(d, videoType(v) || 'Video', v.title, has(v.speaker) ? pub(v.speaker) : '', [{ label: 'Khutbahs and videos', route: 'khutbahs' }, { label: v.title }])
      + section(`<div class="container--narrow prose stack">${videoMedia(v, 'card-media--detail')}
${has(v.description) ? `<p class="lead">${esc(pub(v.description))}</p>` : ''}
<p><a class="button button--primary" href="${esc(v.url)}" rel="noopener">Watch on YouTube</a></p>
<p><a class="text-link" href="${url(d, 'khutbahs')}">All khutbahs and videos</a></p></div>`),
      { type: 'Video' });
  }
}

/* ---- Search ---- */
{
  const r = 'search';
  addPage(r, 'Search | Toronto Islamic Centre', 'Search programs, events, announcements and pages.',
    pageHero(r, 'Search', 'Search the site', 'Programs, events, announcements and pages.', [{ label: 'Search' }])
    + section(`<form class="form search-form" data-search-form data-search-index="${fileUrl(r, 'search-index.json')}?v=${SEARCH_INDEX_TOKEN}" data-search-base="${prefix(r)}" role="search">
${field('search-query', 'Search', input('search-query', 'q', 'search', 'autocomplete="off" placeholder="e.g. weekend school"'))}
<button class="button button--primary" type="submit">Search</button></form>
<div class="search-results" data-search-results aria-live="polite"></div>
<noscript><p class="notice">Search needs JavaScript. Browse <a href="${url(r, 'programs')}">programs &amp; events</a> or <a href="${url(r, 'announcements')}">announcements</a> instead.</p></noscript>`),
    { search: false, sitemap: false });
}

/* ---- 404 ---- */
addPage('', 'Page not found | Toronto Islamic Centre', 'The page you are looking for has moved or no longer exists.',
  section(`<div class="container--narrow prose stack"><p class="eyebrow">404</p><h1>This page is not here</h1>
<p class="lead">The page you are looking for has moved or no longer exists. The masjid is still at ${esc(site.address.street)}.</p>
<p class="cluster"><a class="button button--primary" href="${url('')}">Home</a> <a class="button button--secondary" href="${url('', 'programs')}">Programs &amp; Events</a> <a class="button button--ghost" href="${url('', 'contact')}">Contact us</a></p></div>`),
  { file: join(OUT, '404.html'), notFound: true, exclude: true });

/* ---- Redirect stubs (never overwrite a real page) ---- */
const realRoutes = new Set(pages.map((p) => p.route));
let stubCount = 0;
for (const rd of redirects) {
  const from = cleanRoute(rd.from);
  if (!from) continue;
  if (realRoutes.has(from)) { warn('redirect skipped, real page exists: ' + from); continue; }
  const target = url(from, rd.to || '');
  const file = from.endsWith('.html') ? join(OUT, from) : join(OUT, from, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8">
<title>Moved | ${esc(site.name)}</title>
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<link rel="canonical" href="${esc(target)}">
</head><body><p>This page has moved. <a href="${esc(target)}">Continue to the new page</a>.</p></body></html>
`);
  stubCount++;
}

/* ---- Assets, favicon, robots, sitemap, search index ---- */
for (const [dest, src] of Object.entries(ASSET_SOURCES)) {
  mkdirSync(dirname(join(OUT, dest)), { recursive: true });
  cpSync(join(ROOT, src), join(OUT, dest));
}
const extraAssets = join(ROOT, 'src/assets/images');
if (existsSync(extraAssets)) cpSync(extraAssets, join(OUT, 'assets/images'), { recursive: true });

// Simple geometric mark generated for the preview — not the centre's logo.
writeFileSync(join(OUT, 'favicon.svg'),
`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="6" fill="#1f4429"/><path d="M32 10c7 8 12 12 12 21v23H20V31c0-9 5-13 12-21z" fill="none" stroke="#e4f0dc" stroke-width="3"/><circle cx="32" cy="8" r="2.5" fill="#5cab3b"/></svg>\n`);

writeFileSync(join(OUT, 'robots.txt'), LAUNCH
  ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  : `# Preview build — not the live site. Set launch.enabled=true in\n# src/config/site.config.json and rebuild to allow indexing.\nUser-agent: *\nDisallow: /\n`);

const sitemapPages = pages.filter((p) => p.inSitemap).sort((a, b) => a.route.localeCompare(b.route));
writeFileSync(join(OUT, 'sitemap.xml'),
`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
+ sitemapPages.map((p) => `  <url><loc>${esc(SITE_URL + '/' + (p.route ? p.route + '/' : ''))}</loc></url>`).join('\n')
+ `\n</urlset>\n`);

// url/path are relative to the site root; the search form carries data-search-base.
const searchIndex = JSON.stringify(pages.filter((p) => p.inSearch).sort((a, b) => a.route.localeCompare(b.route)).map((p) => ({
  title: p.title.replace(/ \| Toronto Islamic Centre$/, ''),
  url: p.route ? p.route + '/' : './', path: p.route ? p.route + '/' : './',
  type: p.type, description: p.description, excerpt: p.description, text: p.text,
})), null, 2) + '\n';
writeFileSync(join(OUT, 'search-index.json'), searchIndex);
{
  const file = join(OUT, 'search', 'index.html');
  const html = readFileSync(file, 'utf8');
  if (!html.includes(SEARCH_INDEX_TOKEN)) throw new Error('search page lost its index version token');
  writeFileSync(file, html.replaceAll(SEARCH_INDEX_TOKEN, contentVersion(searchIndex)));
}

console.log(`[build] ${pages.length} pages + 404 + ${stubCount} redirect stubs -> docs/ (${LAUNCH ? 'LAUNCH: indexable' : 'preview: noindex'})`);

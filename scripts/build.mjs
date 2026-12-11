// Toronto Islamic Centre — dependency-free static site generator.
// Node >= 18, no npm install. Output: docs/ (GitHub Pages, main branch /docs).
// Every internal link and asset is RELATIVE to the page's route depth, so the
// site works at the GitHub Pages project subpath
// (/toronto-islamic-centre-website/) and later at a custom-domain root.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const stripTags = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const safeJSON = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

const JS_FILES = ['tic-fluid-type.js', 'tic-prayer.js', 'tic-hero-sky.js', 'tic-loan-figures.js', 'tic-nav.js', 'forms.js', 'site.js'];
const pages = []; // {route,title,description,type,text}

/* ---------------- shared fragments ---------------- */
const jumuahHooks = () => (site.jumuah || []).map((j) =>
  `<div data-jumuah-sitting data-order="${esc(j.order)}" data-khutbah="${esc(j.khutbah)}" data-iqamah="${esc(j.iqamah)}" hidden></div>`).join('');

function navPanelLinks(route, items) {
  return items.filter(Boolean).map((i) =>
    `<a href="${esc(i.href)}"${i.desc ? ` data-description="${esc(i.desc)}"` : ''}>${esc(i.label)}</a>`).join('');
}
function programNav(route, slug, desc) {
  const p = programs.find((x) => x.slug === slug);
  return p ? { href: url(route, 'programs/' + p.slug), label: p.name, desc } : null;
}

function header(route) {
  const progSections = [
    ['Every week', [programNav(route, 'youth-night', 'Fridays after Isha, ages 13–18'), programNav(route, 'sisters-circle', 'Second Friday, 6:00 pm'), programNav(route, 'tafsir-halaqa', 'Wednesdays, 7:30 pm'), programNav(route, 'quran-circle', 'Daily after Fajr')]],
    ['Learning', [programNav(route, 'weekend-school', 'Grades 1–8, Sundays'), programNav(route, 'hifz-program', 'Weekday mornings'), programNav(route, 'new-muslim-foundations', 'Six weeks, free'), programNav(route, 'arabic-for-adults', 'Two levels')]],
    ['Services', [programNav(route, 'nikah-and-marriage', 'Booking and counselling'), programNav(route, 'janazah', 'Same-day arrangements'), programNav(route, 'zakat-clinic', 'Ramadan weekends'), programNav(route, 'family-counselling', 'By appointment')]],
  ].filter(([, items]) => items.some(Boolean));
  const kinds = ['community', 'youth', 'fundraising', 'interfaith'];
  return `<header class="site-header">
<div class="top-bar"><div class="top-bar__inner container">
<a class="top-bar__prayer" href="${url(route, 'prayer')}">Next prayer <span data-hero-next-name></span> <span data-hero-next-time></span></a>
<p class="top-bar__contact">${esc(site.address.street)}, ${esc(site.address.city)} · <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> · <a href="mailto:${esc(site.email)}">${esc(site.email)}</a> · <a href="${url(route, 'search')}">Search</a></p>
</div></div>
<nav class="navbar" aria-label="Primary"><div class="navbar-content container">
<a class="brand" href="${url(route)}"><span class="brand__mark" aria-hidden="true">${esc(site.shortName || 'TIC')}</span><span class="brand__text">${esc(site.name)}</span></a>
<div class="nav-menu">
<a class="nav-link" href="${url(route, 'prayer')}">Prayer</a>
<div class="nav-group" data-nav-group="programs"><a class="nav-link" href="${url(route, 'programs')}">Programs</a>
<div class="nav-panel"><div class="nav-panel-grid">
${progSections.map(([t, items]) => `<section class="nav-panel-section"><p class="nav-panel-title">${esc(t)}</p>${navPanelLinks(route, items)}</section>`).join('\n')}
</div><div class="nav-panel-footer"><a href="${url(route, 'programs')}">All programs</a> <a href="${url(route, 'events')}">Program calendar</a> <a href="${url(route, 'volunteer')}">Volunteer with a program</a></div></div></div>
<div class="nav-group" data-nav-group="events"><a class="nav-link" href="${url(route, 'events')}">Events</a>
<div class="nav-panel"><div class="nav-panel-grid"><section class="nav-panel-section"><p class="nav-panel-title">By kind</p>
${kinds.map((k) => `<a href="${url(route, 'events', '?kind=' + k)}" data-description="${esc(k[0].toUpperCase() + k.slice(1))} events">${esc(k[0].toUpperCase() + k.slice(1))}</a>`).join('')}
</section></div><div class="nav-panel-footer"><a href="${url(route, 'events')}">All events</a> <a href="${url(route, 'contact')}">Host an event at the centre</a></div></div></div>
<a class="nav-link" href="${url(route, 'announcements')}">Announcements</a>
<a class="nav-link" href="${url(route, 'volunteer')}">Volunteer</a>
<a class="nav-link" href="${url(route, 'order-free-quran')}">Order Free Qur'an</a>
<a class="button button--donate" href="${url(route, 'donations')}">Donate</a>
</div>
<button class="nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-label="Menu"><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></button>
</div>
<div class="nav-mobile" data-nav-mobile hidden>
<div data-nav-mobile-list data-nav-mobile-for="programs"></div>
<div data-nav-mobile-list data-nav-mobile-for="events"></div>
</div></nav></header>`;
}

const honeypot = () => `<div class="honeypot" aria-hidden="true"><label>Website <input type="text" name="website" autocomplete="off" tabindex="-1"></label></div>`;
const formStatus = () => `<div class="form-status" data-form-status role="status" aria-live="polite" hidden></div>`;

function bulletinForm(id, placeholder) {
  return `<form class="form bulletin-form" data-tic-form="bulletin" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<div class="field"><label class="field__label" for="${id}">Email address</label>
<input id="${id}" name="Email" type="email" required autocomplete="email" placeholder="${esc(placeholder)}">
<p class="field__error" data-field-error hidden></p></div>
${honeypot()}<button class="button button--primary" type="submit">Subscribe</button>${formStatus()}</form>`;
}

function footer(route) {
  const s = site.social || {};
  return `<footer class="footer"><div class="container footer__grid">
<div class="footer__brand"><p class="footer__heading">Come and pray with us</p>
<p>${esc(site.address.full)}<br>Office: ${esc(site.officeHours)}<br><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a><br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
<p class="cluster"><a class="button button--donate" href="${url(route, 'donations')}">Donate</a> <a class="button button--secondary" href="${url(route, 'volunteer')}">Volunteer</a></p></div>
<nav aria-label="Take part"><p class="footer__heading">Take part</p><ul class="footer__links">
<li><a href="${url(route, 'prayer')}">Prayer times</a></li><li><a href="${url(route, 'programs')}">Programs</a></li>
<li><a href="${url(route, 'events')}">Events</a></li><li><a href="${url(route, 'volunteer')}">Volunteer</a></li>
<li><a href="${url(route, 'live-stream')}">Live stream</a></li><li><a href="${url(route, 'khutbahs')}">Khutbahs and videos</a></li>
<li><a href="${url(route, 'display')}">Masjid Display</a></li></ul></nav>
<nav aria-label="About"><p class="footer__heading">About</p><ul class="footer__links">
<li><a href="${url(route, 'about')}">About the centre</a></li><li><a href="${url(route, 'announcements')}">Announcements</a></li>
<li><a href="${url(route, 'community-loan')}">The community loan</a></li><li><a href="${url(route, 'order-free-quran')}">Order a free Qur'an</a></li>
<li><a href="${url(route, 'contact')}">Contact</a></li><li><a href="${url(route, 'search')}">Search</a></li></ul></nav>
<div><p class="footer__heading">The weekly bulletin</p><p>Prayer changes, programs and announcements. One email, Thursday evening.</p>
${bulletinForm('footer-bulletin-email', 'Email address')}</div>
</div>
<div class="container footer__bottom">
<p>Registered charity ${esc(site.charityNumber)}. Tax receipts issued for every donation.</p>
<p>${esc(site.address.street)}, ${esc(site.address.city)} — ${esc(site.phoneDisplay)} — ${esc(site.email)}</p>
<p class="cluster">${s.instagram ? `<a href="${esc(s.instagram)}" rel="noopener">Instagram</a>` : ''} ${s.youtube ? `<a href="${esc(s.youtube)}" rel="noopener">YouTube</a>` : ''} ${s.tiktok ? `<a href="${esc(s.tiktok)}" rel="noopener">TikTok</a>` : ''}</p>
<p>© ${new Date().getFullYear()} ${esc(site.name)}.</p>
</div></footer>`;
}

function layout(route, { title, description, body, bare = false, notFound = false, bodyClass = '' }) {
  const canonical = LAUNCH ? SITE_URL + '/' + (cleanRoute(route) ? cleanRoute(route) + '/' : '') : '';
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
${notFoundScript}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${LAUNCH && !notFound ? `<link rel="canonical" href="${esc(canonical)}">` : '<meta name="robots" content="noindex, nofollow">'}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="${esc(site.name)}">
${canonical && !notFound ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<link rel="icon" href="${fileUrl(route, 'favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri+Quran&amp;family=IBM+Plex+Sans:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&amp;family=Noto+Naskh+Arabic:wght@400;500;600&amp;display=swap">
<link rel="stylesheet" href="${fileUrl(route, 'assets/css/site.css')}">
<script>window.TIC_CONFIG = ${safeJSON(config)};</script>
<script type="application/ld+json">${safeJSON(org)}</script>
</head>
<body${bodyClass ? ` class="${esc(bodyClass)}"` : ''}>
<a class="skip-link" href="#main">Skip to main content</a>
${jumuahHooks()}
${bare ? '' : header(route)}
<main id="main">
${body}
</main>
${bare ? '' : footer(route)}
${JS_FILES.map((f) => `<script src="${fileUrl(route, 'assets/js/' + f)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

function addPage(route, title, description, body, opts = {}) {
  const html = layout(route, { title, description, body, ...opts });
  const file = opts.file || join(OUT, cleanRoute(route), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (!opts.exclude) pages.push({ route: cleanRoute(route), title, description, type: opts.type || 'Page', text: stripTags(body).slice(0, 1200) });
  return html;
}

const pageHero = (route, eyebrow, h1, lead = '', crumbs = []) => `<section class="page-hero"><div class="page-hero__inner container">
${crumbs.length ? `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="${url(route)}">Home</a></li>${crumbs.map((c) => c.route !== undefined ? `<li><a href="${url(route, c.route)}">${esc(c.label)}</a></li>` : `<li aria-current="page">${esc(c.label)}</li>`).join('')}</ol></nav>` : ''}
${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${esc(h1)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}
</div></section>`;

const section = (inner, cls = '') => `<section class="section ${cls}"><div class="container">${inner}</div></section>`;
const heading = (eyebrow, h2, lead = '') => `<div class="section-heading">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h2>${esc(h2)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div>`;

/* ---------------- prayer fragments ---------------- */
function prayerTable() {
  const rows = [['fajr', 'Fajr'], ['sunrise', 'Sunrise'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
  return `<p class="muted" data-prayer-date></p>
<p data-prayer-countdown></p>
<div class="skeleton" data-prayer-skeleton aria-hidden="true"></div>
<p class="notice" data-prayer-state role="status" hidden></p>
<div class="table-wrap"><table class="prayer-table" data-prayer-table>
<thead><tr><th scope="col">Prayer</th><th scope="col">Adhan</th><th scope="col">Iqamah</th></tr></thead>
<tbody>${rows.map(([k, n]) => `<tr data-prayer-row="${k}"><th scope="row">${n}</th><td><span data-tic-adhan="${k}"></span></td><td>${k === 'sunrise' ? '—' : `<span data-iqamah-time="${k}"></span>`}</td></tr>`).join('\n')}</tbody>
</table></div>
<p class="muted" data-prayer-asof></p>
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
const programCard = (route, p) => `<article class="card program-card" data-filter-item="${esc(slugify(p.group))}" data-filter-category="${esc(slugify(p.group))}">
${has(p.label) ? `<p class="card__eyebrow">${esc(pub(p.label))}</p>` : ''}
<h3 class="card__title"><a href="${url(route, 'programs/' + p.slug)}">${esc(p.name)}</a></h3>
${has(p.details) ? `<p class="card__meta">${esc(pub(p.details))}</p>` : ''}
${has(p.description) ? `<p class="card__body">${esc(pub(p.description))}</p>` : ''}
<p><a class="card__link" href="${url(route, 'programs/' + p.slug)}">Program details</a></p></article>`;

const isFuture = (e) => isoDay(e.date) >= todayTO;
const eventCard = (route, e) => `<article class="card event-card" data-filter-item="${esc(slugify(e.kind))}" data-filter-category="${esc(slugify(e.kind))}" data-date="${esc(isoDay(e.date))}">
<p class="card__eyebrow">${esc(e.kind || 'Event')}${isFuture(e) ? '' : ' · Past event'}</p>
<h3 class="card__title"><a href="${url(route, 'events/' + e.slug)}">${esc(e.name)}</a></h3>
<p class="card__meta"><time datetime="${esc(isoDay(e.date))}">${esc(fmtDate(e.date))}</time>${has(e.time) ? ' · ' + esc(pub(e.time)) : ''}${has(e.location) ? '<br>' + esc(pub(e.location)) : ''}</p>
${has(e.summary) ? `<p class="card__body">${esc(pub(e.summary))}</p>` : ''}
${isFuture(e) && has(e.status) ? `<p><span class="tag">${esc(pub(e.status))}</span></p>` : ''}
<p><a class="card__link" href="${url(route, 'events/' + e.slug)}">Event details</a></p></article>`;

const announcementCard = (route, a) => `<article class="card announcement-card" data-filter-item="${esc(slugify(a.category))}" data-filter-category="${esc(slugify(a.category))}">
<p class="card__eyebrow">${esc(a.homepageTag && route === '' ? a.homepageTag : a.category || 'Announcement')}${a.pinned ? ' · Pinned' : ''}</p>
<h3 class="card__title"><a href="${url(route, 'announcements/' + a.slug)}">${esc(a.name)}</a></h3>
<p class="card__meta"><time datetime="${esc(isoDay(a.postedOn))}">${esc(fmtDate(a.postedOn))}</time></p>
${has(a.excerpt) ? `<p class="card__body">${esc(pub(a.excerpt))}</p>` : ''}
<p><a class="card__link" href="${url(route, 'announcements/' + a.slug)}">Read announcement</a></p></article>`;

const videoCard = (route, v) => `<article class="card video-card" data-filter-item="${esc(slugify(v.type))}" data-filter-category="${esc(slugify(v.type))}">
<p class="card__eyebrow">${esc([v.type, v.badge].filter(Boolean).join(' · ') || 'Video')}</p>
<h3 class="card__title"><a href="${url(route, 'khutbahs/' + v.slug)}">${esc(v.title)}</a></h3>
${has(v.speaker) ? `<p class="card__meta">${esc(pub(v.speaker))}</p>` : ''}
${has(v.description) ? `<p class="card__body">${esc(pub(v.description))}</p>` : ''}
${has(v.meta) ? `<p class="card__meta">${esc(pub(v.meta))}</p>` : ''}
<p><a class="card__link" href="${url(route, 'khutbahs/' + v.slug)}">About this video</a></p></article>`;

function filterBar(values, param) {
  return `<div class="filter-bar" role="group" aria-label="Filter" data-filter-param="${esc(param)}">
<button type="button" class="filter-chip" data-filter-value="all" aria-pressed="true">All</button>
${values.map((v) => `<button type="button" class="filter-chip" data-filter-value="${esc(slugify(v))}" aria-pressed="false">${esc(v)}</button>`).join('')}
</div>`;
}

/* ---------------- loan ---------------- */
function loanBlock(route, full = false) {
  const L = site.loan || {};
  const lent = Number(L.lent) || 0, repaid = Number(L.repaid) || 0, due = Number(L.due) || 0;
  const outstanding = lent - repaid, pct = lent ? (repaid / lent * 100).toFixed(1) : '0.0';
  return `<div data-loan-src="1" data-lent="${lent}" data-repaid="${repaid}" data-due="${due}" data-due-label="${esc(L.dueLabel || '')}" data-due-month="${esc(L.dueMonth || '')}" data-asof="${esc(L.asOf || '')}" hidden></div>
<div class="stats-grid">
<div class="stat"><p class="stat__value" data-loan="lent-long">${moneyLong(lent)}</p><p class="stat__label">Originally lent</p></div>
<div class="stat"><p class="stat__value" data-loan="repaid-long">${moneyLong(repaid)}</p><p class="stat__label">Repaid so far</p></div>
<div class="stat"><p class="stat__value" data-loan="outstanding-long">${moneyLong(outstanding)}</p><p class="stat__label">Still outstanding</p></div>
<div class="stat"><p class="stat__value" data-loan="due">${moneyLong(due)}</p><p class="stat__label">Due <span data-loan="due-month">${esc(L.dueMonth || '')}</span></p></div>
</div>
<div class="progress"><div class="progress__bar" id="repaid-progress" data-loan-bar></div></div>
<p class="muted"><span data-loan="percent">${pct}%</span> repaid as of <span data-loan="asof">${esc(L.asOf || '')}</span>.</p>
${full ? '' : `<p><a class="text-link" href="${url(route, 'community-loan')}">How the loan works</a></p>`}`;
}

/* ---------------- form field helpers ---------------- */
function field(id, label, input, { hint = '', full = false } = {}) {
  return `<div class="field${full ? ' field--full' : ''}"><label class="field__label" for="${id}">${esc(label)}</label>${input}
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
  const snap = videos.find((v) => v.snapshotDate)?.snapshotDate;
  addPage(r, 'Toronto Islamic Centre | Masjid at Yonge & Bloor',
    "Five daily prayers, Qur'an classes, youth programs and community events at 817 Yonge St. A masjid built by the community, owned by the community.",
`<section class="hero-sky" data-phase="day" data-sky="light">
<div class="hero-sky__gradient hero-sky__gradient--a" aria-hidden="true"></div>
<div class="hero-sky__gradient hero-sky__gradient--b" aria-hidden="true"></div>
<div class="hero-sky__stars" aria-hidden="true"></div>
<div class="hero-sky__sun" aria-hidden="true"></div>
<div class="hero-sky__moon" aria-hidden="true"></div>
<div class="hero-sky__content">
<p class="basmala arabic" lang="ar" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
<h1>A masjid built by the community, owned by the community</h1>
<p class="lead">Five daily prayers, Qur'an classes, youth programs and open doors at Yonge &amp; Bloor.</p>
<div class="prayer-card" data-hero-card>
<p class="prayer-card__label" data-hero-date></p>
<div class="skeleton" data-hero-skeleton aria-hidden="true"></div>
<p class="prayer-card__label">Next prayer</p>
<p class="prayer-card__name" data-hero-next-name></p>
<p class="prayer-card__time" data-hero-next-time></p>
<p class="prayer-card__meta"><span data-hero-next-label></span> <span data-hero-countdown></span></p>
<p class="prayer-card__meta" data-hero-adhan></p>
<p class="prayer-card__meta" data-hero-now></p>
<p class="prayer-card__state" data-hero-state role="status" hidden></p>
<p class="prayer-card__meta">Jumu'ah khutbah ${(site.jumuah || []).map((j) => esc(j.khutbah)).join(' &amp; ')}</p>
<p class="prayer-card__meta" data-hero-asof></p>
</div>
<p class="hero-actions cluster"><a class="button button--donate" href="${url(r, 'donations')}">Donate</a> <a class="button button--ghost" href="${url(r, 'prayer')}">This month's prayer times</a></p>
</div></section>
${homeAnn.length ? `<section class="announcement-strip" aria-label="Current announcements"><div class="container"><p class="eyebrow">Announcements</p>${homeAnn.map((a) => `<p><a href="${url(r, 'announcements/' + a.slug)}">${esc(a.name)}</a></p>`).join('')}<p><a href="${url(r, 'announcements')}">All announcements</a></p></div></section>` : ''}
${section(`${heading('Prayer', "Today's iqamah times")}${prayerTable()}<p><a class="text-link" href="${url(r, 'prayer')}">Full prayer timetable</a></p>`, 'section--cream')}
${section(`${heading('Programs', 'Programs this season')}<div class="card-grid card-grid--3">${featured.map((p) => programCard(r, p)).join('')}</div><p><a class="text-link" href="${url(r, 'programs')}">All programs</a></p>`)}
${section(`${heading('The community loan', `400 families lent ${moneyLong(Number(site.loan?.lent) || 0)} so this masjid would never carry interest`, 'No bank, no interest, no fixed return. Every dollar repaid goes back to a neighbour who trusted the community with it.')}${loanBlock(r)}`, 'section--deep')}
${section(`${heading('Events', upcoming.length ? 'Coming up' : 'Recent events')}
${upcoming.length ? `<div class="card-grid card-grid--3">${upcoming.slice(0, 3).map((e) => eventCard(r, e)).join('')}</div>`
  : `<p class="muted">No upcoming events are listed right now. These are the most recent past events.</p><div class="card-grid card-grid--3">${past.slice(0, 3).map((e) => eventCard(r, e)).join('')}</div>`}
<p><a class="text-link" href="${url(r, 'events')}">All events</a></p>`)}
${videos.length ? section(`${heading('Watch', 'Latest videos', snap ? `A snapshot of the centre's YouTube channel captured ${fmtDate(snap)} — not a live feed.` : "From the centre's YouTube channel.")}
<div class="card-grid card-grid--3">${videos.slice(0, 3).map((v) => videoCard(r, v)).join('')}</div>
<p><a class="text-link" href="${url(r, 'khutbahs')}">Khutbahs and videos</a></p>`, 'section--cream') : ''}
${section(`<div class="container--narrow">${heading('Stay in touch', 'The weekly bulletin', 'Prayer changes, programs and announcements. One email, Thursday evening.')}${bulletinForm('home-bulletin-email', 'Your best email')}</div>`)}`,
    { type: 'Home' });
}

/* ---- Programs ---- */
{
  const r = 'programs';
  const groups = [...new Set(programs.map((p) => p.group).filter(Boolean))];
  addPage(r, 'Programs | Toronto Islamic Centre', 'Weekly circles, Qur\'an classes for every age, and family services at the Toronto Islamic Centre.',
    pageHero(r, 'Programs', 'Everything running this season', 'Weekly circles, classes for every age, and the services families ask for most. Times and registration details are on each program page.', [{ label: 'Programs' }])
    + section(`<div data-filter-group="group">${filterBar(groups, 'group')}
<div class="card-grid card-grid--3">${programs.map((p) => programCard(r, p)).join('\n')}</div>
<p class="empty-state" data-filter-empty hidden>No programs in this group.</p></div>
<hr class="divider"><p>Next prayer <span data-hero-next-name></span> <span data-hero-next-time></span> · <a class="text-link" href="${url(r, 'prayer')}">Full prayer timetable</a></p>`),
    { type: 'Programs' });

  for (const p of programs) {
    const d = 'programs/' + p.slug;
    const facts = [['Teacher', has(p.teacher)], ['Days', has(p.days)], ['Times', has(p.times)], ['Who it is for', has(p.label)], ['Group', has(p.group)]].filter(([, v]) => v);
    addPage(d, `${p.name} | Toronto Islamic Centre`, pub(p.description) || `${p.name} at the Toronto Islamic Centre.`,
      pageHero(d, p.group || 'Program', p.name, has(p.details) ? pub(p.details) : '', [{ label: 'Programs', route: 'programs' }, { label: p.name }])
      + section(`<div class="detail-layout"><div class="prose stack">
${has(p.description) ? `<p class="lead">${esc(pub(p.description))}</p>` : ''}
<h2>Registration</h2>
<p>Ask at the desk after any prayer, or call the office on <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> during office hours, ${esc(site.officeHours)}.${p.slug === 'weekend-school' ? ' Weekend School registration is also taken at the weekend school office.' : ''}${p.slug === 'janazah' ? ' For a janazah, call immediately — do not wait for office hours.' : ''}</p>
<h2>Getting in touch</h2>
<p>Call the office on <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a>, email <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>, or ask at the desk after any prayer.</p>
<p class="cluster"><a class="button button--primary" href="${url(d, 'contact')}">Contact the office</a> <a class="button button--ghost" href="${url(d, 'programs')}">All programs</a></p>
</div><aside class="detail-aside"><h2>At a glance</h2>
<dl class="fact-list">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
<div><dt>Where</dt><dd>${esc(site.address.full)}</dd></div></dl></aside></div>`),
      { type: 'Program' });
  }
}

/* ---- Events ---- */
function eventForm(e) {
  const full = (e.capacity && e.registered >= e.capacity) || /full/i.test(e.status || '');
  if (!isFuture(e)) return `<div class="notice"><h2>Registration closed</h2><p>This event has already taken place.</p></div>`;
  if (full) return `<h2>Join the waitlist</h2><p>This event is full. Leave your email and we will tell you if a place opens up.</p>
<form class="form" data-tic-form="event-waitlist" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<input type="hidden" name="Event" value="${esc(e.name)}"><input type="hidden" name="Next-Event" value="">
<div class="form-grid">${field('waitlist-email', 'Email', input('waitlist-email', 'Email', 'email', 'required autocomplete="email"'))}</div>
${check('Register-Early', 'Let me know about the next one too')}
${honeypot()}<button class="button button--primary" type="submit">Join the waitlist</button>${formStatus()}</form>`;
  if (!e.formEnabled) return `<div class="notice"><h2>Registration</h2><p>${has(e.registrationNote) ? esc(pub(e.registrationNote)) : 'No registration form is open for this event. Call the office on ' + esc(site.phoneDisplay) + ' with any questions.'}</p></div>`;
  return `<h2>Register</h2>${has(e.registrationNote) ? `<p>${esc(pub(e.registrationNote))}</p>` : ''}
<form class="form" data-tic-form="event-registration" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<input type="hidden" name="Event" value="${esc(e.name)}">
<div class="form-grid">
${field('reg-first', 'First name', input('reg-first', 'First-Name', 'text', 'required autocomplete="given-name"'))}
${field('reg-last', 'Last name', input('reg-last', 'Last-Name', 'text', 'required autocomplete="family-name"'))}
${field('reg-email', 'Email', input('reg-email', 'Email', 'email', 'required autocomplete="email"'))}
${field('reg-phone', 'Phone', input('reg-phone', 'Phone', 'tel', 'required autocomplete="tel"'), { hint: 'So we can reach you about changes.' })}
${field('reg-guests', 'Guests', input('reg-guests', 'Guests', 'number', 'required min="1" step="1" value="1"'), { hint: 'Number of people coming, including you.' })}
</div>
${check('Newsletter', 'Send me the weekly bulletin')}
${honeypot()}<button class="button button--primary" type="submit">Register</button>${formStatus()}</form>`;
}
{
  const r = 'events';
  const kinds = ['community', 'youth', 'fundraising', 'interfaith'];
  addPage(r, 'Events | Toronto Islamic Centre', 'Open houses, halaqas, iftars and planning nights at the Toronto Islamic Centre.',
    pageHero(r, 'Events', 'What is on at the centre', 'Open houses, halaqas, iftars and planning nights. Everyone is welcome unless a listing says otherwise.', [{ label: 'Events' }])
    + section(`<div data-filter-group="kind">${filterBar(kinds, 'kind')}
<h2>Upcoming</h2>
${upcoming.length ? `<div class="card-grid card-grid--3">${upcoming.map((e) => eventCard(r, e)).join('')}</div>`
      : `<div class="empty-state"><p>No upcoming events are listed right now.</p><p>Subscribe to the weekly bulletin below, or call the office on ${esc(site.phoneDisplay)} to ask what is coming.</p></div>`}
<h2>Past events</h2>
${past.length ? `<div class="card-grid card-grid--3">${past.map((e) => eventCard(r, e)).join('')}</div>` : '<p class="empty-state">No past events are archived yet.</p>'}
<p class="empty-state" data-filter-empty hidden>No events of this kind.</p></div>`),
    { type: 'Events' });

  for (const e of events) {
    const d = 'events/' + e.slug;
    const facts = [['Date', fmtDate(e.date)], ['Time', has(e.time)], ['Location', has(e.location)], ['Kind', has(e.kind)],
      ['Status', isFuture(e) ? has(e.status) : 'Past event'], ['Arrival', has(e.arrivalNote)]].filter(([, v]) => v);
    addPage(d, `${e.name} | Toronto Islamic Centre`, pub(e.summary) || `${e.name} at the Toronto Islamic Centre.`,
      pageHero(d, e.kind || 'Event', e.name, has(e.summary) ? pub(e.summary) : '', [{ label: 'Events', route: 'events' }, { label: e.name }])
      + section(`<div class="detail-layout"><div class="prose stack">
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
    pageHero(r, 'Volunteer sign up', 'The masjid runs on people who show up', 'Around ninety volunteers keep the musallah, the kitchen, the library and the washroom working. Tell us what you can do and how often, and the coordinator for that area will be in touch.', [{ label: 'Volunteer' }])
    + section(`<div class="detail-layout"><div>
<form class="form" data-tic-form="volunteer" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
<fieldset class="form-section"><legend>Where you would like to help</legend>
<div class="checkbox-grid">${areas.map(([n, l]) => check(n, l)).join('')}</div></fieldset>
<fieldset class="form-section"><legend>When you can help</legend>
<div class="checkbox-grid">${when.map(([n, l]) => check(n, l)).join('')}</div></fieldset>
<fieldset class="form-section"><legend>About you</legend>
<fieldset class="field"><legend class="field__label">Are you a brother or a sister?</legend>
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
<p><label class="choice"><input type="checkbox" name="Privacy-consent" value="Yes" required> <span>I understand the Toronto Islamic Centre will store the details on this form to arrange my volunteering and will not share them outside the centre.</span></label></p>
</fieldset>
${honeypot()}
<button class="button button--primary" type="submit">Submit registration</button>
${formStatus()}
<p><a class="text-link" href="${url(r, 'contact')}">Ask a question first</a></p>
</form></div>
<aside class="detail-aside"><h2>What happens next</h2><ol class="steps">
<li class="step">The coordinator for each area you picked receives your form the same day.</li>
<li class="step">You will hear from at least one of them within a week.</li>
<li class="step">Your first shift is a shadow shift. Nobody is left on their own.</li></ol></aside>
</div>`), { type: 'Page' });
}

/* ---- Donations ---- */
{
  const r = 'donations';
  addPage(r, 'Donate | Toronto Islamic Centre', 'Give to the Toronto Islamic Centre. Registered charity ' + site.charityNumber + '. Tax receipts for every gift.',
    pageHero(r, 'Donate', 'Your gift keeps the doors open', 'Every donation receives an official tax receipt.', [{ label: 'Donate' }])
    + section(`<div class="prose stack">
<p class="lead">Registered charity — ${esc(site.charityNumber)}. Tax receipts for every gift.</p>
<p><a class="button button--donate" href="${esc(site.external?.donorChoice || '')}" rel="noopener">Give online through DonorChoice</a></p>
<p class="muted">Online giving is handled by DonorChoice, the centre's donation provider. The link opens their page for the Toronto Islamic Centre.</p>
<h2>Other ways to give</h2>
<div class="card-grid card-grid--3">
<article class="card"><h3 class="card__title">In person</h3><p class="card__body">Cash, cheque or card at the front desk, ${esc(site.officeHours)}. A receipt is issued on the spot.</p></article>
<article class="card"><h3 class="card__title">By cheque</h3><p class="card__body">Payable to Toronto Islamic Centre, ${esc(site.address.full)}. Write the campaign on the memo line.</p></article>
<article class="card"><h3 class="card__title">Community loan</h3><p class="card__body">Repay a Qard Hasan — families who lent to the building fund can be repaid or convert their loan to a donation.</p><p><a class="card__link" href="${url(r, 'community-loan')}">About the loan</a></p></article>
</div>
<p>Questions about a receipt? Call or email the office: <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a>, <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.</p>
<p><a class="text-link" href="${url(r, 'about')}">Where every dollar goes</a></p>
</div>`));
}

/* ---- Prayer ---- */
{
  const r = 'prayer';
  addPage(r, 'Prayer times | Toronto Islamic Centre', 'Adhan and iqamah times at 817 Yonge Street, Toronto, updated daily.',
    pageHero(r, 'Prayer', 'Prayer times today', 'Adhan and iqamah at 817 Yonge Street, updated daily.', [{ label: 'Prayer times' }])
    + section(prayerTable())
    + section(`${heading('Jumu\'ah', "Jumu'ah, every Friday")}${jumuahBlock()}`, 'section--cream')
    + section(`${heading('This month', 'Monthly iqamah times')}
<p class="muted" data-monthly-iqamah-status>The approved monthly iqamah schedule will appear here when the centre publishes it. Today's live times are above.</p>
<div class="table-wrap"><table class="prayer-table" data-monthly-iqamah>
<thead><tr><th scope="col">Date</th><th scope="col">Fajr</th><th scope="col">Dhuhr</th><th scope="col">Asr</th><th scope="col">Maghrib</th><th scope="col">Isha</th></tr></thead>
<tbody></tbody></table></div>`)
    + section(`<div class="container--narrow"><h2>Email me when prayer times change</h2>
<form class="form" data-tic-form="prayer-notification" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate>
${field('prayer-notify-email', 'Email address', input('prayer-notify-email', 'Email', 'email', 'required autocomplete="email"'))}
${honeypot()}<button class="button button--primary" type="submit">Notify me</button>${formStatus()}</form></div>`, 'section--green'));
}

/* ---- Display (musallah TV) ---- */
{
  const r = 'display';
  const pinned = sortedAnn[0];
  addPage(r, 'Masjid Display | Toronto Islamic Centre', 'Live prayer display for the musallah.',
`<section class="display-page"><div class="display-shell">
<p class="display-clock" data-display-clock></p>
<p data-display-date></p>
<p class="display-next">Next · <span data-hero-next-name></span> <span data-hero-next-label></span> <span data-hero-next-time></span> <span data-hero-countdown></span></p>
<div class="display-grid"><div>${prayerTable()}</div>
<aside><h2>Jumu'ah</h2>${(site.jumuah || []).map((j) => `<p>${esc(j.name)}<br>Khutbah ${esc(j.khutbah)} · Iqamah ${esc(j.iqamah)}</p>`).join('')}</aside>
<aside><h1 class="visually-hidden">Masjid display</h1>
<h2>Coming up</h2>
${pinned ? `<p class="lead">${esc(pinned.name)}</p><p>${esc(pub(pinned.excerpt))}</p>` : '<p>Alhamdulillah after thanking Allah and with your beautiful efforts, we can say TIC is a permanent masjid for everyone.</p>'}
<p>Prayer times, events and donations:<br><strong>torontoislamiccentre.com</strong></p>
</aside></div>
<div class="display-controls"><button class="icon-button" type="button" data-fullscreen aria-label="Full screen"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5"/></svg></button></div>
</div></section>`, { bare: true, bodyClass: 'display-page', type: 'Display' });
}

/* ---- Announcements ---- */
{
  const r = 'announcements';
  const cats = ['Facility', 'Prayer', 'Programs', 'Urgent'];
  addPage(r, 'Announcements | Toronto Islamic Centre', 'Prayer changes, facility notices and program news from the Toronto Islamic Centre.',
    pageHero(r, 'Announcements', 'Everything the masjid has told the community', 'Prayer changes, facility notices and program news, newest first. Nothing is removed once posted.', [{ label: 'Announcements' }])
    + section(`<div data-filter-group="category">${filterBar(cats, 'category')}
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
${loanBlock(r, true)}
<h2>How a riba-free purchase actually worked</h2>
<ol class="steps">
<li class="step"><strong>Families pledged, not donated.</strong> Each lender signed a promissory note for a fixed amount, repayable on a published schedule. Nobody gave up ownership of their money.</li>
<li class="step"><strong>The masjid bought outright.</strong> With the full amount in hand there was no mortgage, no lender and no interest — the condition the community set from the beginning.</li>
<li class="step"><strong>Repayment comes from giving.</strong> Every donation to this campaign goes to repaying lenders. When a note comes due, the money must be there.</li>
</ol>
<h2>Questions lenders ask</h2>
<h3>Can I be repaid early?</h3><p>Yes. Contact the finance committee and the request goes to the next board meeting.</p>
<h3>Can I convert my loan into a donation?</h3><p>Many have. A receipt is issued for the forgiven amount in the year you sign the waiver.</p>
<h3>Where are the audited statements?</h3><p>Audited statements will be published on the <a href="${url(r, 'about')}">About page</a> when the centre supplies them.</p>
<blockquote class="quote"><p class="verse-quran arabic" lang="ar" dir="rtl">مَن ذَا الَّذِي يُقْرِضُ اللَّهَ قَرْضًا حَسَنًا</p>
<p>Who is it that will lend to Allah a goodly loan? <cite>Al-Baqarah 2:245</cite></p></blockquote>
<p class="cluster"><a class="button button--donate" href="${url(r, 'donations')}">Donate</a> <a class="button button--ghost" href="${url(r, 'contact')}">Talk to the finance committee</a></p>
</div>`));
}

/* ---- Free Qur'an ---- */
{
  const r = 'order-free-quran';
  addPage(r, 'Order Free Quran | Toronto Islamic Centre', "Request a free English translation of the Qur'an through the Toronto Islamic Centre's order page.",
    pageHero(r, 'Free Qur\'an', 'Order a Free Qur\'an', "Request a free English translation through the centre's order page.", [{ label: 'Order a free Qur\'an' }])
    + section(`<div class="container--narrow prose stack">
<p>Orders are taken on the centre's order page. If you would rather pick up a copy or ask a question first, call the office on <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> or come by ${esc(site.address.full)}.</p>
<p><a class="button button--primary" href="${esc(site.external?.freeQuran || '')}" rel="noopener">Click to order</a></p>
</div>`));
}

/* ---- About ---- */
{
  const r = 'about';
  addPage(r, 'About | Toronto Islamic Centre', 'A masjid at Yonge & Bloor, built by the community and owned by the community.',
    pageHero(r, 'About', 'About the Toronto Islamic Centre', '', [{ label: 'About' }])
    + section(`<div class="prose stack">
<h2>Who we are</h2>
<p>The Toronto Islamic Centre is a masjid at Yonge &amp; Bloor, in the heart of downtown Toronto — a masjid built by the community, owned by the community. Five daily prayers, Qur'an classes, youth programs, and open doors.</p>
<h2>How we got here</h2>
<p>In 2019 more than four hundred families lent the centre ${moneyLong(Number(site.loan?.lent) || 0)} as qard hasan — a loan with no interest and no return — so the masjid could buy its building at 817 Yonge Street outright, with no mortgage and no bank. The masjid is repaying that loan year by year, and today the building belongs to the community. <a href="${url(r, 'community-loan')}">How the loan works</a>.</p>
<h2>What we do</h2>
<ul><li>Daily prayers and Jumu'ah — two jama'ahs every Friday</li><li>Qur'an classes for every age</li><li>Weekend school for children</li><li>Youth programs</li><li>New Muslim support</li><li>Nikah, janazah, and family services</li><li>A library, a kitchen, and a hall open to the neighbourhood</li></ul>
<h2>Audited statements</h2>
<p>Audited statements will be published here when the centre supplies them.</p>
<h2>Visit us</h2>
<p>${esc(site.address.full)}<br>Office: ${esc(site.officeHours)}<br><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> · <a href="mailto:${esc(site.email)}">${esc(site.email)}</a><br>Registered charity ${esc(site.charityNumber)}.</p>
<p class="cluster"><a class="button button--donate" href="${url(r, 'donations')}">Donate</a> <a class="button button--secondary" href="${url(r, 'volunteer')}">Volunteer</a> <a class="button button--ghost" href="${url(r, 'contact')}">Contact us</a></p>
</div>`));
}

/* ---- Contact ---- */
{
  const r = 'contact';
  addPage(r, 'Contact | Toronto Islamic Centre', 'Contact the Toronto Islamic Centre, 817 Yonge St, Toronto.',
    pageHero(r, 'Contact', 'Contact us', 'Questions about a programme, a booking, a donation receipt, or anything else — send a message and the office will reply. For urgent matters, call the office.', [{ label: 'Contact' }])
    + section(`<div class="detail-layout"><div>
<form class="form" data-tic-form="contact" data-contact-email="${esc(site.email)}" data-contact-phone="${esc(site.phoneDisplay)}" novalidate><div class="form-grid">
${field('contact-name', 'Name', input('contact-name', 'Name', 'text', 'required autocomplete="name"'))}
${field('contact-email', 'Email', input('contact-email', 'Email', 'email', 'required autocomplete="email"'))}
${field('contact-phone', 'Phone (optional)', input('contact-phone', 'Phone', 'tel', 'autocomplete="tel"'))}
${field('contact-subject', 'Subject (optional)', select('contact-subject', 'Subject', ['General question', 'Programme question', 'Donation or receipt', 'Hall booking', 'Something else']))}
${field('contact-message', 'Message', '<textarea id="contact-message" name="Message" rows="6" maxlength="5000" required></textarea>', { full: true })}
</div>${honeypot()}
<button class="button button--primary" type="submit">Send message</button>${formStatus()}</form>
</div><aside class="detail-aside"><h2>The centre</h2><dl class="fact-list">
<div><dt>Visit</dt><dd>${esc(site.address.full)}</dd></div>
<div><dt>Office hours</dt><dd>${esc(site.officeHours)}</dd></div>
<div><dt>Phone</dt><dd><a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a></dd></div>
<div><dt>Email</dt><dd><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></dd></div></dl>
<div class="notice"><p><strong>For a janazah:</strong> call <a href="${esc(site.phoneHref)}">${esc(site.phoneDisplay)}</a> immediately — do not wait for office hours or use the form.</p></div>
</aside></div>`));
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
      : `<div class="notice"><p><strong>Nothing is streaming right now.</strong> When Jumu'ah or a programme is streamed, it is on the centre's YouTube channel.</p></div>`}
<p><a class="button button--primary" href="${esc(ls.channelUrl || site.social?.youtube || '')}" rel="noopener">Toronto Islamic Centre on YouTube</a></p>
<h2>Recent videos</h2>
<div class="card-grid card-grid--3">${videos.slice(0, 3).map((v) => videoCard(r, v)).join('')}</div>
<p><a class="text-link" href="${url(r, 'khutbahs')}">All khutbahs and videos</a></p>
</div>`));

  const k = 'khutbahs';
  const types = [...new Set(videos.map((v) => v.type).filter(Boolean))];
  const snap = videos.find((v) => v.snapshotDate)?.snapshotDate;
  addPage(k, 'Khutbahs and videos | Toronto Islamic Centre', 'Talks and recitations recorded at the Toronto Islamic Centre.',
    pageHero(k, 'Watch', 'Khutbahs and videos', snap ? `Talks and recitations from the centre's YouTube channel — a snapshot captured ${fmtDate(snap)}, not a live feed.` : 'Talks and recitations recorded at the centre.', [{ label: 'Khutbahs and videos' }])
    + section(`<div data-filter-group="type">${types.length > 1 ? filterBar(types, 'type') : ''}
<div class="card-grid card-grid--3">${videos.map((v) => videoCard(k, v)).join('')}</div>
<p class="empty-state" data-filter-empty hidden>Nothing in this group.</p></div>
<p><a class="text-link" href="${esc(site.social?.youtube || '')}" rel="noopener">More on YouTube</a></p>`));

  for (const v of videos) {
    const d = 'khutbahs/' + v.slug;
    addPage(d, `${v.title} | Toronto Islamic Centre`, pub(v.description) || v.title,
      pageHero(d, v.type || 'Video', v.title, has(v.speaker) ? pub(v.speaker) : '', [{ label: 'Khutbahs and videos', route: 'khutbahs' }, { label: v.title }])
      + section(`<div class="container--narrow prose stack">
${has(v.description) ? `<p class="lead">${esc(pub(v.description))}</p>` : ''}
${has(v.meta) ? `<p class="muted">${esc(pub(v.meta))}</p>` : ''}
${v.snapshotDate ? `<p class="muted">Listed from a snapshot of the centre's YouTube channel captured ${esc(fmtDate(v.snapshotDate))}.</p>` : ''}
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
    + section(`<form class="form search-form" data-search-form data-search-index="${fileUrl(r, 'search-index.json')}" data-search-base="${prefix(r)}" role="search">
${field('search-query', 'Search', input('search-query', 'q', 'search', 'autocomplete="off" placeholder="e.g. weekend school"'))}
<button class="button button--primary" type="submit">Search</button></form>
<div class="search-results" data-search-results aria-live="polite"></div>
<noscript><p class="notice">Search needs JavaScript. Browse <a href="${url(r, 'programs')}">programs</a>, <a href="${url(r, 'events')}">events</a> or <a href="${url(r, 'announcements')}">announcements</a> instead.</p></noscript>`));
}

/* ---- 404 ---- */
addPage('', 'Page not found | Toronto Islamic Centre', 'The page you are looking for has moved or no longer exists.',
  section(`<div class="container--narrow prose stack"><p class="eyebrow">404</p><h1>This page is not here</h1>
<p class="lead">The page you are looking for has moved or no longer exists. The masjid is still at ${esc(site.address.street)}.</p>
<p class="cluster"><a class="button button--primary" href="${url('')}">Home</a> <a class="button button--secondary" href="${url('', 'programs')}">Programs</a> <a class="button button--ghost" href="${url('', 'contact')}">Contact us</a></p></div>`),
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
for (const [src, dest] of [['src/assets/css/site.css', 'assets/css/site.css'],
  ...JS_FILES.map((f) => ['src/assets/js/' + f, 'assets/js/' + f])]) {
  const s = join(ROOT, src);
  if (!existsSync(s)) { warn('asset not present yet, HTML still references it: ' + src); continue; }
  mkdirSync(dirname(join(OUT, dest)), { recursive: true });
  cpSync(s, join(OUT, dest));
}
const extraAssets = join(ROOT, 'src/assets/images');
if (existsSync(extraAssets)) cpSync(extraAssets, join(OUT, 'assets/images'), { recursive: true });

// Simple geometric mark generated for the preview — not the centre's logo.
writeFileSync(join(OUT, 'favicon.svg'),
`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#1f4429"/><path d="M32 10c7 8 12 12 12 21v23H20V31c0-9 5-13 12-21z" fill="none" stroke="#e4f0dc" stroke-width="3"/><circle cx="32" cy="8" r="2.5" fill="#5cab3b"/></svg>\n`);

writeFileSync(join(OUT, 'robots.txt'), LAUNCH
  ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  : `# Preview build — not the live site. Set launch.enabled=true in\n# src/config/site.config.json and rebuild to allow indexing.\nUser-agent: *\nDisallow: /\n`);

const sitemapPages = [...pages].sort((a, b) => a.route.localeCompare(b.route));
writeFileSync(join(OUT, 'sitemap.xml'),
`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
+ sitemapPages.map((p) => `  <url><loc>${esc(SITE_URL + '/' + (p.route ? p.route + '/' : ''))}</loc></url>`).join('\n')
+ `\n</urlset>\n`);

// url/path are relative to the site root; the search form carries data-search-base.
writeFileSync(join(OUT, 'search-index.json'), JSON.stringify(sitemapPages.map((p) => ({
  title: p.title.replace(/ \| Toronto Islamic Centre$/, ''),
  url: p.route ? p.route + '/' : './', path: p.route ? p.route + '/' : './',
  type: p.type, description: p.description, excerpt: p.description, text: p.text,
})), null, 2) + '\n');

console.log(`[build] ${pages.length} pages + 404 + ${stubCount} redirect stubs -> docs/ (${LAUNCH ? 'LAUNCH: indexable' : 'preview: noindex'})`);

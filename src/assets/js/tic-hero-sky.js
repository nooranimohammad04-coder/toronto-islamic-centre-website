/*
 * TIC living hero sky. Loaded by the static generator AFTER tic-prayer.js.
 * MARKUP (layers absolute inset 0; discs absolute 0/0, round, sun 56/40px, moon 48/36px):
 * <section class="hero-sky" data-phase="day" data-sky="light">
 *  <div class="hero-sky__gradient hero-sky__gradient--a"></div>
 *  <div class="hero-sky__gradient hero-sky__gradient--b"></div>
 *  <div class="hero-sky__stars"></div><div class="hero-sky__sun"></div>
 *  <div class="hero-sky__moon"></div>
 *  <div class="hero-sky__content">Basmala,H1,[data-hero-card],line,Donate,link</div>
 * </section> CSS flips on [data-sky="dark"]; card stays ink.
 * DOWN: iqamah down -> sky still works, card adhan-only (tic-prayer.js);
 * both down/invalid -> clock-only, no bodies, skeleton.
 */
(function () {
var hero = document.querySelector('.hero-sky'); if (!hero) return;
var q=function(s){return hero.querySelector('.hero-sky__'+s)},E=' cubic-bezier(.2,0,0,1)';
var A = q('gradient--a'), B = q('gradient--b'),
    stars = q('stars'), sun = q('sun'),
    moon = q('moon'), front = A, phase = null, state = null;
if (!A || !B || !sun || !moon) return;
var still = matchMedia('(prefers-reduced-motion: reduce)');
var P = {
  dawn: ['#dce8d5','#eef2e6','#f7f3ea','#fdf6e0','rgba(253,246,224,.6)',0],
  day:  ['#e4f0dc','#f2f6ec','#fbf8f1','#ffffff','rgba(255,255,255,.7)',0],
  dusk: ['#0f2a19','#1f4429','#efe7d6','#f7f3ea','rgba(247,243,234,.5)',.3],
  night:['#0f2a19','#142f1d','#1f4429','#fbf8f1','rgba(251,248,241,.35)',1]
};
var shadow = document.createElement('div');
shadow.style.cssText = 'position:absolute;inset:0;border-radius:50%;background:rgba(15,42,25,.92)';
moon.style.overflow='hidden';moon.appendChild(shadow);
if (stars && !stars.children.length) { // static stars
  var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (var i = 0; i < 24; i++) {
    var d = document.createElement('span'), s = rnd() < .5 ? 1 : 2;
    d.style.cssText = 'position:absolute;border-radius:50%;background:#fff;width:' + s +
      'px;height:' + s + 'px;opacity:' + (.3 + rnd() * .2).toFixed(2) +
      ';left:' + (rnd() * 100).toFixed(1) + '%;top:' + (rnd() * 70).toFixed(1) + '%';
    stars.appendChild(d);
  }
}
function paint(next) {
  if (next === phase) return;
  var p = P[next], back = front === A ? B : A, first = !phase;
  back.style.background = 'linear-gradient(180deg,' + p[0] + ' 0%,' + p[1] + ' 55%,' + p[2] + ' 100%)';
  [A, B].forEach(function (l) {
    l.style.transition = still.matches || first ? 'none' : 'opacity 2000ms'+E;
  });
  back.style.opacity = 1; front.style.opacity = 0;
  front = back; phase = next;
  hero.dataset.phase=next;hero.dataset.sky=( next === 'dusk' || next === 'night' ? 'dark':'light');
  if (stars) stars.style.opacity = p[5];
  sun.style.background = p[3]; sun.style.boxShadow = '0 0 60px 24px ' + p[4];
  moon.style.background = '#fbf8f1';
  moon.style.boxShadow = '0 0 40px 12px rgba(251,248,241,.35)';
}
function place(el, t) {
  if (t == null || t < 0 || t > 1) { el.style.opacity = 0; return; }
  var w = hero.clientWidth, h = hero.clientHeight, a = Math.PI * t;
  var x = w * (.5 + .38 * Math.cos(a));
  var y = h * (.85 - (w <= 767 ? .48 : .58) * Math.sin(a));
  el.style.transition = still.matches ? 'none' : 'transform 2000ms'+E+',opacity 200ms'+E;
  el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)';
  el.style.opacity = 1;
}
function moonT(now, sunrise) {
  var age = (((now - 947182440) / 86400) % 29.530588853 + 29.530588853) % 29.530588853;
  var p = age / 29.530588853, rise = sunrise + p * 86400;
  shadow.style.transform = 'translateX(' +
    (p < .5 ? -200 * p : 200 * (1 - p)).toFixed(1) + '%)';
  for (var k = -1; k <= 0; k++) {
    var r = rise + k * 86400, s = r + 12.4 * 3600;
    if (now >= r && now <= s) return (now - r) / (s - r);
  }
  return null;
}
function tick() {
  var now = Date.now() / 1000;
  var ad = state && state.adhan && state.adhan[state.today];
  var ok = state && (state.status === 'ok' || state.status === 'adhan-only') &&
           ad && ad.sunrise != null && ad.maghrib != null;
  hero.dataset.skyState=ok?state.status:'clock-only';
  if (!ok) {
    var h = +new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto',
      hour: '2-digit', hourCycle: 'h23' }).format(new Date()) % 24;
    paint(h >= 6 && h < 18 ? 'day' : 'night'); place(sun, null); place(moon, null); return;
  }
  var sr = ad.sunrise, ss = ad.maghrib; // Maghrib=sunset
  paint(now < sr - 2700 || now >= ss + 2700 ? 'night' :
        now < sr + 3600 ? 'dawn' : now < ss - 3600 ? 'day' : 'dusk');
  var t = (now - sr) / (ss - sr);
  place(sun, t >= 0 && t <= 1 ? t : null);
  place(moon, now < sr || now >= ss ? moonT(now, sr) : null);
}
tick();
var ready = window.TICPrayer && window.TICPrayer.ready;
if (ready) ready.then(function (s) { state = s; tick(); }, tick);
setInterval(tick, 60000);
addEventListener('resize', tick);
})();

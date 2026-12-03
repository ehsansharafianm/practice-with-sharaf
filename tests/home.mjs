// Home page checks: home layout A (2 x 2 cards), welcome line, language choice only on a first visit,
// "Start practising", and link-preview tags on every main page. Usage: node home.mjs <folder for screenshots>
import { launch } from './lib.mjs';
const OUT = process.argv[2] || '.';
const BASE = 'http://localhost:8000/';
const LIVE = 'https://ehsansharafianm.github.io/sharaf-language-lab/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const browser = await launch();

async function fresh(w = 1280, h = 900) {
  const ctx = await browser.createBrowserContext(); // empty storage = a first visit
  const p = await ctx.newPage();
  await p.setViewport(w < 600 ? { width: w, height: h, isMobile: true, hasTouch: true } : { width: w, height: h });
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  return p;
}
const home = (p) => p.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const cards = [...document.querySelectorAll('.features .feature')].map((c) => { const r = c.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), name: c.querySelector('h2').textContent }; });
  return {
    line: (document.querySelector('.hero-line') || {}).textContent,
    pick: vis(document.querySelector('.first-pick')),
    go: vis(document.querySelector('.hero-go')) ? document.querySelector('.hero-go').getAttribute('href') : null,
    goText: (document.querySelector('.hero-go') || {}).textContent,
    cols: new Set(cards.map((c) => c.x)).size, rows: new Set(cards.map((c) => c.y)).size, order: cards.map((c) => c.name).join(', '),
    lang: window.PEWE_LANG, stored: localStorage.getItem('pewe-lang'),
    wide: document.documentElement.scrollWidth > innerWidth
  };
});

// 1. First visit: welcome line, language choice, Start practising
{
  const p = await fresh();
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  let s = await home(p);
  check('Welcome line is line 2', s.line === 'Listen, repeat and remember. Free English and Spanish practice in your browser.', s.line);
  check('First visit: the language choice is shown', s.pick && s.stored === null);
  check('"Start practising" opens Vocabulary', s.go === 'vocabulary/' && s.goText === 'Start practising', s.go);
  check('Wide screen: cards are 2 x 2, in your order', s.cols === 2 && s.rows === 2 && s.order === 'Vocabulary, Pronunciation Shadowing'.replace(' Shadowing', ', Shadowing Practice').replace('Pronunciation,', 'Pronunciation Practice,') + ', Dictation Practice', `${s.cols} cols × ${s.rows} rows: ${s.order}`);
  await p.screenshot({ path: OUT + '/b2-first-visit.png' });
  await p.click('.lang-card[data-set-lang="en"]');
  await wait(150);
  s = await home(p);
  check('Picking English hides the choice at once (no reload)', !s.pick && s.stored === 'en' && s.go === 'vocabulary/');
  await p.reload({ waitUntil: 'networkidle0' });
  s = await home(p);
  check('Coming back: no language choice, button still there', !s.pick && s.go === 'vocabulary/');
  await p.screenshot({ path: OUT + '/b2-returning.png' });
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), p.click('.hero-go')]);
  check('Clicking "Start practising" lands on Vocabulary', /\/vocabulary\/$/.test(p.url()), p.url());
  check('First visit: no page errors', p.errors.length === 0, p.errors.join(' | '));
  await p.browserContext().close();
}
// 2. First visit, picking Español: page reloads in Spanish, choice hidden
{
  const p = await fresh();
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), p.click('.lang-card[data-set-lang="es"]')]);
  const s = await home(p);
  check('Picking Español: Spanish, choice hidden', s.lang === 'es' && !s.pick && s.stored === 'es');
  const btn = await p.$eval('.lang-switch .lang-btn.on', (b) => b.textContent.trim());
  check('Top-bar switch shows Español', /Español/.test(btn), btn);
  await p.screenshot({ path: OUT + '/b2-spanish.png' });
  check('Spanish: no page errors', p.errors.length === 0, p.errors.join(' | '));
  await p.browserContext().close();
}
// 3. A shared link with ?lang=es counts as a choice; also no flash of the choice before the page settles
{
  const p = await fresh();
  await p.goto(BASE + '?lang=es', { waitUntil: 'domcontentloaded' });
  const early = await p.evaluate(() => getComputedStyle(document.querySelector('.first-pick')).display);
  await p.waitForNetworkIdle();
  check('?lang=es link: choice hidden from the first paint', early === 'none' && !(await home(p)).pick, 'display at first paint: ' + early);
  await p.browserContext().close();
}
// 4. Dark mode and phone
{
  const p = await fresh();
  await p.evaluateOnNewDocument(() => { localStorage.setItem('pewe-theme', 'dark'); localStorage.setItem('pewe-lang', 'en'); });
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await p.screenshot({ path: OUT + '/b2-dark.png' });
  await p.browserContext().close();
  for (const [lbl, first] of [['first visit', true], ['coming back', false]]) {
    const q = await fresh(390, 844);
    if (!first) await q.evaluateOnNewDocument(() => localStorage.setItem('pewe-lang', 'en'));
    await q.goto(BASE, { waitUntil: 'networkidle0' });
    const s = await home(q);
    check(`Phone (${lbl}): one column, no sideways scrolling`, s.cols === 1 && s.rows === 4 && !s.wide);
    await q.screenshot({ path: OUT + `/b2-phone-${first ? 'first' : 'back'}.png`, fullPage: true });
    await q.browserContext().close();
  }
}
// 5. Link-preview tags on the five main pages, and the picture itself
{
  const p = await fresh();
  for (const [path, title] of [['', 'Sharaf Language Lab'], ['vocabulary/', 'Vocabulary · Sharaf Language Lab'], ['pronunciation/', 'Pronunciation Practice · Sharaf Language Lab'], ['shadowing/', 'Shadowing Practice · Sharaf Language Lab'], ['dictation/', 'Dictation Practice · Sharaf Language Lab']]) {
    await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    const m = await p.evaluate(() => {
      const g = (s) => (document.querySelector(s) || {}).content || (document.querySelector(s) || {}).href || null;
      return { title: g('meta[property="og:title"]'), desc: g('meta[property="og:description"]'), d2: g('meta[name="description"]'), img: g('meta[property="og:image"]'), url: g('meta[property="og:url"]'), can: g('link[rel="canonical"]'), card: g('meta[name="twitter:card"]'), n: document.querySelectorAll('meta[property="og:title"]').length };
    });
    check(`/${path}: link-preview tags`, m.n === 1 && m.title === title && m.desc && m.desc === m.d2 && m.img === LIVE + 'og-image.png' && m.url === LIVE + path && m.can === LIVE + path && m.card === 'summary_large_image', m.title);
  }
  const img = await p.goto(BASE + 'og-image.png');
  const size = await p.evaluate(() => { const i = document.querySelector('img'); return i ? i.naturalWidth + 'x' + i.naturalHeight : null; });
  check('Preview picture is served, 1200 × 630', img.status() === 200 && size === '1200x630', size);
  await p.browserContext().close();
}
await browser.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

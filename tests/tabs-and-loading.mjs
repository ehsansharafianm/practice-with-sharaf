// Checks: "More soon" is gone, page tabs work for screen readers and the keyboard,
// and Firestore loads only for signed-in users. Usage: node tabs-and-loading.mjs <folder for screenshots>
import { launch } from './lib.mjs';
const OUT = process.argv[2] || '.';
const BASE = 'http://localhost:8000/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };

const browser = await launch();

// ---------- 1. Home page as a guest (real Firebase, nobody signed in) ----------
{
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [], urls = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => urls.push(r.url()));
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await wait(800);
  const s = await p.evaluate(() => ({
    tabs: [...document.querySelectorAll('.site-tabs .site-tab')].map((t) => t.textContent),
    soonTab: !!document.querySelector('.site-tab.soon'),
    soonCard: !!document.querySelector('.feature.soon'),
    cards: document.querySelectorAll('.features .feature').length,
    signIn: !!document.querySelector('.acct-btn.signin'),
    hint: localStorage.getItem('pewe-signed-in')
  }));
  check('Top bar: 5 page tabs, no "More soon"', s.tabs.join(',') === 'Home,Vocabulary,Pronunciation,Shadowing,Dictation' && !s.soonTab, s.tabs.join(', '));
  check('Home: 4 tool cards, no "coming soon" card', s.cards === 4 && !s.soonCard, 'cards=' + s.cards);
  check('Guest: Sign in button is shown', s.signIn);
  check('Guest: Firebase sign-in code loads', urls.some((u) => /firebase-auth\.js/.test(u)));
  check('Guest: Firestore is NOT downloaded', !urls.some((u) => /firebase-firestore\.js/.test(u)));
  check('Home: no page errors', errors.length === 0, errors.join(' | '));
  await p.screenshot({ path: OUT + '/home-light.png' });
  await p.evaluate(() => document.querySelector('.theme-switch').click());
  await wait(200);
  await p.screenshot({ path: OUT + '/home-dark.png' });
  await p.evaluate(() => document.querySelector('.theme-switch').click());
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.screenshot({ path: OUT + '/home-phone.png', fullPage: true });
  await p.close();
}

// ---------- 2. Signed-in student, with fake Firebase modules ----------
const APP = `export const initializeApp = () => ({});`;
const AUTH = `
let cb; const auth = { currentUser: null };
export const getAuth = () => auth;
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => { auth.currentUser = window.__fakeUser || null; f(auth.currentUser); }, 300); };
export const signOut = async () => { auth.currentUser = null; cb(null); };
export class GoogleAuthProvider {}
export const EmailAuthProvider = { credential: () => ({}) };`;
const FS = `
window.__fsLoadedAt = performance.now();
export const getFirestore = () => ({}); export const doc = () => ({});
export const getDoc = async () => ({ exists: () => true, data: () => ({ words: [{ id: 'w1' }] }) });
export const setDoc = async (r, d) => { (window.__saves = window.__saves || []).push(d); };
export const serverTimestamp = () => 0; export const getDocs = async () => ({ docs: [] }); export const collection = () => ({});`;
async function fakePage(user, hint) {
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [], fsReq = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.evaluateOnNewDocument((user, hint) => {
    window.__fakeUser = user;
    if (hint) localStorage.setItem('pewe-signed-in', '1'); else localStorage.removeItem('pewe-signed-in');
    window.__authAt = null;
    document.addEventListener('pewe-auth', () => { if (window.__authAt === null) window.__authAt = performance.now(); });
  }, user, hint);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (/firebase-firestore\.js/.test(u)) fsReq.push(u);
    const body = /firebase-app\.js/.test(u) ? APP : /firebase-auth\.js/.test(u) ? AUTH : /firebase-firestore\.js/.test(u) ? FS : null;
    if (body) return r.respond({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body });
    if (/firebase-config\.js/.test(u)) return r.respond({ status: 200, contentType: 'text/javascript', body: 'export const firebaseConfig = { apiKey: "test" };' });
    r.continue();
  });
  return { p, errors, fsReq };
}
const USER = { uid: 'u1', email: 'learner@example.com', displayName: 'Test Learner', providerData: [{ providerId: 'google.com' }] };
{
  // First visit after signing in (no hint yet): Firestore loads once the user is known, and data still loads.
  const { p, errors, fsReq } = await fakePage(USER, false);
  await p.goto(BASE + 'dictation/', { waitUntil: 'networkidle0' });
  await p.waitForSelector('.acct-btn.me', { timeout: 10000 });
  await wait(300);
  const r = await p.evaluate(async () => ({ hint: localStorage.getItem('pewe-signed-in'), data: await window.PEWE.load() }));
  check('Signed in: Firestore loads and data is read', fsReq.length === 1 && r.data && r.data.words.length === 1, 'requests=' + fsReq.length);
  check('Signed in: browser remembers "was signed in"', r.hint === '1');
  await p.evaluate(() => window.PEWE.save({ words: [{ id: 'w2' }], days: {} }));
  check('Signed in: saving still works', (await p.evaluate(() => (window.__saves || []).length)) >= 1);
  await p.evaluate(() => window.PEWE.signOut());
  await wait(200);
  check('Sign out: the note is removed', (await p.evaluate(() => localStorage.getItem('pewe-signed-in'))) === null);
  check('Signed-in page: no page errors', errors.length === 0, errors.join(' | '));
  await p.close();
}
{
  // Coming back already signed in: Firestore starts loading at once, before sign-in is confirmed.
  const { p, errors, fsReq } = await fakePage(USER, true);
  await p.goto(BASE + 'vocabulary/', { waitUntil: 'networkidle0' });
  await p.waitForSelector('.acct-btn.me', { timeout: 10000 });
  const t = await p.evaluate(() => ({ fs: window.__fsLoadedAt, auth: window.__authAt }));
  check('Returning student: Firestore starts before sign-in is confirmed', fsReq.length === 1 && t.fs < t.auth, `firestore ${Math.round(t.fs)} ms, signed in ${Math.round(t.auth)} ms`);
  check('Returning student: no page errors', errors.length === 0, errors.join(' | '));
  await p.close();
}
{
  // The note is there but the student signed out somewhere else: page still works as a guest.
  const { p, errors } = await fakePage(null, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await p.waitForSelector('.acct-btn.signin', { timeout: 10000 });
  check('Old note, no user: shows Sign in, removes the note', (await p.evaluate(() => localStorage.getItem('pewe-signed-in'))) === null);
  check('Old note, no user: no page errors', errors.length === 0, errors.join(' | '));
  await p.close();
}

// ---------- 3. Page tabs: ARIA and keyboard, in English and Spanish ----------
const PAGES = ['vocabulary/', 'pronunciation/', 'shadowing/', 'dictation/'];
const tabState = (p) => p.evaluate(() => {
  const tabs = [...document.querySelectorAll('.tabs[role=tablist] .tab')];
  return {
    names: tabs.map((t) => t.dataset.tab),
    active: (document.querySelector('.tab.active') || {}).dataset?.tab,
    selected: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.dataset.tab),
    zero: tabs.filter((t) => t.tabIndex === 0).map((t) => t.dataset.tab),
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.tab : null,
    linked: tabs.every((t) => { const pn = document.getElementById(t.getAttribute('aria-controls')); return pn && pn.getAttribute('role') === 'tabpanel' && pn.getAttribute('aria-labelledby') === t.id; }),
    shown: (document.querySelector('.panel.active') || {}).id
  };
});
const ok1 = (s) => s.selected.length === 1 && s.selected[0] === s.active && s.zero.length === 1 && s.zero[0] === s.active && s.shown === 'tab-' + s.active;
for (const lang of ['en', 'es']) {
  for (const page of PAGES) {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 900 });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + page + '?lang=' + lang, { waitUntil: 'networkidle0' });
    await wait(300);
    const name = page.replace('/', '') + ' (' + lang + ')';
    let s = await tabState(p);
    check(`${name}: tabs linked to panels, one selected`, s.linked && ok1(s), `active=${s.active} selected=${s.selected} tabindex0=${s.zero}`);
    const n = s.names.length, start = s.names.indexOf(s.active);
    await p.focus(`.tab[data-tab="${s.active}"]`);
    await p.keyboard.press('ArrowRight');
    s = await tabState(p);
    const exp = s.names[(start + 1) % n];
    check(`${name}: Right arrow opens the next tab`, s.active === exp && s.focus === exp && ok1(s), `now ${s.active}`);
    await p.keyboard.press('End');
    s = await tabState(p);
    check(`${name}: End opens the last tab`, s.active === s.names[n - 1] && ok1(s), `now ${s.active}`);
    await p.keyboard.press('ArrowRight');
    s = await tabState(p);
    check(`${name}: Right arrow on the last tab goes to the first`, s.active === s.names[0] && s.focus === s.names[0] && ok1(s), `now ${s.active}`);
    await p.keyboard.press('ArrowLeft');
    await p.keyboard.press('Home');
    s = await tabState(p);
    check(`${name}: Left and Home work`, s.active === s.names[0] && ok1(s), `now ${s.active}`);
    await p.click(`.tab[data-tab="${s.names[2]}"]`);
    s = await tabState(p);
    check(`${name}: mouse click keeps ARIA in step`, s.active === s.names[2] && ok1(s), `now ${s.active}`);
    check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
    if (page === 'shadowing/' && lang === 'en') {
      await p.focus('.tab[data-tab="video"]'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft');
      await wait(150);
      await p.screenshot({ path: OUT + '/tabs-keyboard-focus.png', clip: { x: 0, y: 0, width: 1280, height: 330 } });
    }
    await p.close();
  }
}
// A page that switches tab from its own code (Vocabulary: library "Add" button opens Add word).
{
  const p = await browser.newPage();
  await p.goto(BASE + 'vocabulary/', { waitUntil: 'networkidle0' });
  await p.click('.tab[data-tab="library"]');
  await p.evaluate(() => document.getElementById('libAdd').click());
  const s = await tabState(p);
  check('Vocabulary: switching tab from a button keeps ARIA in step', s.active === 'mine' && ok1(s), `now ${s.active}`);
  await p.close();
}

await browser.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

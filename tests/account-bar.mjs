// The account button must not jump when moving between pages: it should show its final state
// ("Sign in", or the student's name) from the first moment the top bar appears.
// Uses fake Firebase modules that answer slowly, like a real network. Usage: node account-bar.mjs
import { launch } from './lib.mjs';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const slow = (body, ms) => `await new Promise((r) => setTimeout(r, ${ms}));\n` + body; // top-level await = a slow download
const APP = `export const initializeApp = () => ({});`;
const AUTH = `
let cb; const auth = { currentUser: null };
export const getAuth = () => auth;
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => { auth.currentUser = window.__fakeUser || null; f(auth.currentUser); }, 400); };
export const signOut = async () => { auth.currentUser = null; cb(null); };
export class GoogleAuthProvider {}
export const EmailAuthProvider = { credential: () => ({}) };`;
const FS = `
export const getFirestore = () => ({}); export const doc = (fs, c, id) => ({ c, id });
export const getDoc = async (r) => ({ exists: () => r.c !== 'teachers' || !!window.__fakeTeacher, data: () => ({}) });
export const setDoc = async () => {}; export const serverTimestamp = () => 0; export const getDocs = async () => ({ docs: [] }); export const collection = () => ({});`;

const browser = await launch();
const ctx = await browser.createBrowserContext();
const p = await ctx.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = r.url();
  const body = /firebase-app\.js/.test(u) ? slow(APP, 300) : /firebase-auth\.js/.test(u) ? slow(AUTH, 300) : /firebase-firestore\.js/.test(u) ? FS : null;
  if (body) return r.respond({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body });
  if (/firebase-config\.js/.test(u)) return r.respond({ status: 200, contentType: 'text/javascript', body: 'export const firebaseConfig = { apiKey: "test" };' });
  r.continue();
});
// Write down every look the account corner has, from the moment the top bar exists.
await p.evaluateOnNewDocument(() => {
  window.__fakeUser = JSON.parse(sessionStorage.getItem('fakeUser') || 'null');
  window.__fakeTeacher = sessionStorage.getItem('fakeTeacher') === '1';
  window.__looks = [];
  const look = () => {
    const bar = window.__peweBar; if (!bar) return;
    const a = bar.querySelector('.acct');
    const s = (a ? (a.querySelector('.signin') ? 'Sign in' : a.querySelector('.me') ? 'Name:' + a.querySelector('.acct-name').textContent : 'empty') : 'none')
      + (bar.querySelector('.teacher-tab') ? ' +Teacher' : '');
    if (window.__looks[window.__looks.length - 1] !== s) window.__looks.push(s);
  };
  // Look once per painted frame: that is what the eye sees.
  document.addEventListener('pewe-bar', () => { const t0 = performance.now(); const tick = () => { look(); if (performance.now() - t0 < 4000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
});
const visit = async (path) => { await p.goto('http://localhost:8000/' + path, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 500)); return p.evaluate(() => window.__looks); };
const PAGES = ['', 'vocabulary/', 'pronunciation/', 'shadowing/', 'dictation/'];

// Guest: "Sign in" from the start on every page
await p.goto('http://localhost:8000/'); await p.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('pewe-acct'); localStorage.removeItem('pewe-signed-in'); });
for (const pg of PAGES) { const l = await visit(pg); check(`Guest /${pg}: always "Sign in"`, l.join(' > ') === 'Sign in', l.join(' > ')); }

// Student signs in (first page may change once, since this browser did not know them yet)
await p.evaluate(() => sessionStorage.setItem('fakeUser', JSON.stringify({ uid: 'u1', email: 'ehsan@example.com', displayName: 'Ehsan Test', providerData: [{ providerId: 'google.com' }] })));
let l = await visit('');
check('First page after signing in ends on the name', l[l.length - 1] === 'Name:Ehsan', l.join(' > '));
for (const pg of PAGES) { l = await visit(pg); check(`Signed in /${pg}: name from the start, no jump`, l.join(' > ') === 'Name:Ehsan', l.join(' > ')); }
// The menu still opens with the real details once ready
await p.click('.acct-btn.me');
const menu = await p.$eval('.acct-menu', (m) => !m.hidden && /ehsan@example\.com/.test(m.textContent));
check('Profile menu opens with the email', menu);

// Clicking the name before Firebase is ready opens the menu once it is
await p.goto('http://localhost:8000/dictation/', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('.acct-btn.me');
await p.click('.acct-btn.me');
const early = await p.waitForFunction(() => { const m = document.querySelector('.acct-menu'); return m && !m.hidden; }, { timeout: 5000 }).then(() => true, () => false);
check('Early click on the name opens the menu when ready', early);

// Teacher: the Teacher tab is there from the start too
await p.evaluate(() => sessionStorage.setItem('fakeTeacher', '1'));
l = await visit('');
check('Teacher: first page ends with the Teacher tab', l[l.length - 1] === 'Name:Ehsan +Teacher', l.join(' > '));
for (const pg of PAGES) { l = await visit(pg); check(`Teacher /${pg}: name and Teacher tab from the start`, l.join(' > ') === 'Name:Ehsan +Teacher', l.join(' > ')); }

// Sign out: the next pages show "Sign in" from the start
await p.evaluate(() => { sessionStorage.removeItem('fakeTeacher'); window.PEWE.signOut(); });
await new Promise((r) => setTimeout(r, 200));
await p.evaluate(() => sessionStorage.setItem('fakeUser', 'null'));
for (const pg of ['', 'shadowing/']) { l = await visit(pg); check(`After sign-out /${pg}: "Sign in" from the start`, l.join(' > ') === 'Sign in', l.join(' > ')); }

// Signed out somewhere else (this browser still remembers the name): corrects itself to "Sign in"
await p.evaluate(() => localStorage.setItem('pewe-acct', JSON.stringify({ name: 'Ehsan Test', teacher: true })));
l = await visit('vocabulary/');
check('Remembered name but signed out elsewhere: ends on "Sign in"', l[l.length - 1] === 'Sign in', l.join(' > '));
// Clicking "Sign in" before Firebase has loaded still opens the dialog
await p.evaluate(() => localStorage.removeItem('pewe-acct'));
await p.goto('http://localhost:8000/', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('.acct-btn.signin');
await p.click('.acct-btn.signin');
await p.waitForSelector('dialog[open].auth-dialog', { timeout: 5000 }).then(() => check('Early click on "Sign in" opens the dialog', true), () => check('Early click on "Sign in" opens the dialog', false));
check('No page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

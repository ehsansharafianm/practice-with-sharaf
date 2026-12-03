// Profile menu: Set a password / Change password, with fake Firebase modules (no real account is used).
import { launch } from './lib.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const APP = `export const initializeApp = () => ({});`;
const AUTH = `
const user = { uid: 'u1', email: 'learner@example.com', displayName: 'Test Learner', providerData: [{ providerId: 'google.com' }] };
window.__calls = []; window.__needRecent = true;
let cb; const auth = { currentUser: null };
export const getAuth = () => auth;
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => { auth.currentUser = user; f(user); }, 50); };
export const signOut = async () => { auth.currentUser = null; cb(null); };
export class GoogleAuthProvider {}
export const EmailAuthProvider = { credential: (e, p) => ({ e, p }) };
export const linkWithCredential = async (u, c) => {
  window.__calls.push(['link', c.e, c.p]);
  if (window.__needRecent) { window.__needRecent = false; const e = new Error('x'); e.code = 'auth/requires-recent-login'; throw e; }
  u.providerData.push({ providerId: 'password' }); window.__pw = c.p;
};
export const reauthenticateWithPopup = async () => { window.__calls.push(['google']); };
export const reauthenticateWithCredential = async (u, c) => { window.__calls.push(['reauth', c.p]); if (c.p !== window.__pw) { const e = new Error('x'); e.code = 'auth/wrong-password'; throw e; } };
export const updatePassword = async (u, p) => { window.__calls.push(['update', p]); window.__pw = p; };
export const sendPasswordResetEmail = async (a, e) => { window.__calls.push(['reset', e]); };
export const signInWithPopup = async () => {}; export const signInWithRedirect = async () => {};
export const signInWithEmailAndPassword = async () => {}; export const createUserWithEmailAndPassword = async () => {}; export const updateProfile = async () => {};`;
const FS = `
export const getFirestore = () => ({}); export const doc = () => ({});
export const getDoc = async () => ({ exists: () => true, data: () => ({}) });
export const setDoc = async () => {}; export const serverTimestamp = () => 0; export const getDocs = async () => ({ docs: [] }); export const collection = () => ({});`;

const browser = await launch();
const p = await browser.newPage();
await p.setViewport({ width: 1100, height: 900 });
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = r.url();
  const body = /firebase-app\.js/.test(u) ? APP : /firebase-auth\.js/.test(u) ? AUTH : /firebase-firestore\.js/.test(u) ? FS : null;
  if (body) return r.respond({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body });
  if (/firebase-config\.js/.test(u)) return r.respond({ status: 200, contentType: 'text/javascript', body: 'export const firebaseConfig = { apiKey: "test" };' });
  r.continue();
});
await p.goto('http://localhost:8000/', { waitUntil: 'networkidle2' });
await p.waitForSelector('.acct-btn.me', { timeout: 10000 });
await p.click('.acct-btn.me');
let menu = await p.$eval('.acct-menu', (m) => m.innerText);
check('Menu shows Google and "No password yet"', /Google/.test(menu) && /No password yet/.test(menu), menu.replace(/\n/g, ' | '));
check('Menu has a "Set a password" button', await p.$eval('.acct-pw', (b) => b.textContent) === 'Set a password');
await p.click('.acct-pw');
await p.waitForSelector('dialog[open] .p-form');
const dlg = () => p.$eval('dialog[open]', (d) => ({ title: d.querySelector('.d-title').textContent, cur: !d.querySelector('.p-cur').hidden, msg: d.querySelector('.p-form .d-msg').textContent, done: !d.querySelector('.p-done').hidden, doneText: d.querySelector('.p-done-text').textContent }));
let d = await dlg();
check('Dialog: Set a password, no current-password field', d.title === 'Set a password' && !d.cur, JSON.stringify(d));
const fill = async (cur, a, b) => p.evaluate((cur, a, b) => { const f = document.querySelector('dialog[open] .p-form'); f.cur.value = cur; f.pass.value = a; f.again.value = b; f.querySelector('.d-submit').click(); }, cur, a, b);
await fill('', 'abc', 'abc'); await wait(100);
check('Too short is refused', /at least 6/.test((await dlg()).msg));
await fill('', 'secret123', 'secret124'); await wait(100);
check('Different passwords are refused', /not the same/.test((await dlg()).msg));
await fill('', 'secret123', 'secret123'); await wait(300);
d = await dlg();
const calls = await p.evaluate(() => window.__calls);
check('Asks Google to confirm, then links the password', JSON.stringify(calls) === JSON.stringify([['link', 'learner@example.com', 'secret123'], ['google'], ['link', 'learner@example.com', 'secret123']]), JSON.stringify(calls));
check('Shows the "password is set" message', d.done && /learner@example.com/.test(d.doneText), d.doneText);
await p.click('dialog[open] .p-ok'); await wait(100);
await p.click('.acct-btn.me');
menu = await p.$eval('.acct-menu', (m) => m.innerText);
check('Menu now shows "Email and password" and Change password', /Email and password/.test(menu) && /Change password/.test(menu), menu.replace(/\n/g, ' | '));
await p.click('.acct-pw'); await p.waitForSelector('dialog[open] .p-form:not([hidden])');
d = await dlg();
check('Dialog: Change password, with current password', d.title === 'Change password' && d.cur, JSON.stringify(d));
await p.evaluate(() => { window.__calls = []; });
await fill('wrong', 'newpass1', 'newpass1'); await wait(200);
check('Wrong current password is refused', /not correct/.test((await dlg()).msg), (await dlg()).msg);
await fill('secret123', 'newpass1', 'newpass1'); await wait(200);
check('Right current password changes it', (await p.evaluate(() => window.__pw)) === 'newpass1' && (await dlg()).done);
await p.click('dialog[open] .p-ok'); await p.click('.acct-btn.me'); await p.click('.acct-pw'); await p.waitForSelector('dialog[open] .p-form:not([hidden])');
await p.evaluate(() => { window.__calls = []; });
await fill('', 'newpass2', 'newpass2'); await wait(200);
check('Empty current password: confirms with Google instead', JSON.stringify(await p.evaluate(() => window.__calls)) === JSON.stringify([['google'], ['update', 'newpass2']]));
await p.click('dialog[open] .p-ok'); await p.click('.acct-btn.me'); await p.click('.acct-pw'); await p.waitForSelector('dialog[open] .p-form:not([hidden])');
await p.evaluate(() => { window.__calls = []; document.querySelector('dialog[open] .p-reset').click(); }); await wait(100);
check('Reset email link sends to the account email', JSON.stringify(await p.evaluate(() => window.__calls)) === JSON.stringify([['reset', 'learner@example.com']]));
await p.evaluate(() => { const f = document.querySelector('dialog[open] .p-form'); f.pass.value = 'x'; f.show.click(); });
check('Show passwords works', await p.$eval('dialog[open] input[name=pass]', (i) => i.type) === 'text');
await p.evaluate(() => { const f = document.querySelector('dialog[open] .p-form'); f.pass.value = ''; f.show.click(); f.cur.value = ''; f.pass.value = 'newpass3'; f.again.value = 'newpass3'; });
await p.screenshot({ path: (process.argv[2] || '.') + '/password.png' });
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
await browser.close(); process.exit(fails ? 1 : 0);

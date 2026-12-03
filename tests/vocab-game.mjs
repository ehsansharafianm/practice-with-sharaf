// Vocabulary · Add word game. Fake spell checker and dictionary.  node vocab-game.mjs <shotdir>
import { launch } from './lib.mjs';
const OUT = process.argv[2] || '.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
async function until(fn, ms, step = 100) { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(step); } return null; }
const DEFS = { journey: 'an act of travelling from one place to another', beautiful: 'pleasing the senses or mind aesthetically', borrow: 'take and use something that belongs to someone else', island: 'a piece of land surrounded by water', weather: 'the state of the atmosphere at a place and time' };
const b = await launch();
const p = await b.newPage();
await p.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await p.evaluateOnNewDocument(() => {
  try { if (!sessionStorage.getItem('t0')) { sessionStorage.setItem('t0', '1'); localStorage.clear(); localStorage.setItem('pewe-lang', 'en'); localStorage.setItem('pewe-theme', 'light'); } } catch (e) {}
  window.__said = [];
  speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 50); };
});
await p.setRequestInterception(true);
p.on('request', (r) => {
  const u = r.url();
  if (u.includes('languagetool.org')) {
    const text = new URLSearchParams(r.postData() || '').get('text') || '';
    const matches = text === 'beautful' ? [{ offset: 0, length: 8, rule: { issueType: 'misspelling' }, replacements: [{ value: 'beautiful' }, { value: 'beautify' }] }] : [];
    return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ matches }) });
  }
  if (u.includes('dictionaryapi.dev')) {
    const w = decodeURIComponent(u.split('/').pop());
    return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify([{ meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: DEFS[w] || 'something' }] }] }]) });
  }
  r.continue();
});
await p.goto('http://localhost:8000/vocabulary/', { waitUntil: 'networkidle2' });
const st = () => p.evaluate(() => ({
  tab: document.querySelector('.tab.active').textContent.trim(), first: document.querySelector('#vocabTabs .tab').textContent.trim(),
  streak: document.getElementById('gStreak').textContent, total: document.getElementById('gTotal').textContent,
  goal: document.getElementById('gGoalText').textContent, slots: document.querySelectorAll('.wp-slot.on').length, chip: document.getElementById('chipScore').textContent,
  preview: !document.getElementById('mPreview').classList.contains('hidden'), stamp: !document.getElementById('mStamp').classList.contains('hidden'),
  done: !document.getElementById('mDone').classList.contains('hidden'), ch: document.getElementById('chOut').textContent, recent: document.querySelectorAll('.wp-chip').length,
  mission: document.getElementById('gMission').classList.contains('done'), head: document.getElementById('dHead').textContent
}));
let s = await st();
check('Add word is the first tab and opens first', /Add word/.test(s.first) && /Add word/.test(s.tab), JSON.stringify([s.first, s.tab]));
check('Empty passport: 0 words, 0 / 5', s.total === '0' && /0 \/ 5/.test(s.goal) && s.slots === 0, JSON.stringify(s));
await p.screenshot({ path: OUT + '/vg-empty.png' });

async function addWord(w) {
  await p.evaluate((w) => { const i = document.getElementById('mEs'); i.value = w; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); }, w);
  await until(() => p.evaluate(() => !document.getElementById('mPreview').classList.contains('hidden') && document.getElementById('mEn').value), 8000);
}
await addWord('journey');
s = await st();
check('Typing a word shows the ticket with its meaning', s.preview && (await p.evaluate(() => document.getElementById('mEn').value)).includes('travelling'));
await p.screenshot({ path: OUT + '/vg-ticket.png' });
await p.click('#mAdd');
await wait(250);
s = await st();
check('Stamp comes down on the ticket, without +5', s.stamp && !(await p.evaluate(() => /\+/.test(document.getElementById('mStamp').textContent))), JSON.stringify(s));
await p.screenshot({ path: OUT + '/vg-stamp.png' });
await until(async () => (await st()).done, 3000);
s = await st();
check('Then: stamped, +5 points, 1 / 5, one slot, streak 1', s.done && s.chip === '5' && /1 \/ 5/.test(s.goal) && s.slots === 1 && s.streak === '1' && s.total === '1' && s.recent === 1, JSON.stringify(s));
// bonus round: wrong, then right on the second try (+2)
await p.evaluate(() => { document.getElementById('chIn').value = 'jurney'; document.getElementById('chCheck').click(); });
s = await st();
check('Bonus: a wrong spelling says try again', /Not quite/.test(s.ch), s.ch);
await p.evaluate(() => { document.getElementById('chIn').value = 'Journey'; document.getElementById('chCheck').click(); });
s = await st();
check('Bonus: right on the 2nd try (no +2 label shown)', /Perfect/.test(s.ch) && !/\+/.test(s.ch) && s.chip === '7', JSON.stringify([s.ch, s.chip]));
await p.screenshot({ path: OUT + '/vg-done.png', fullPage: true });
// misspelled word: pick the suggestion
await p.click('#dMore');
await p.evaluate(() => { const i = document.getElementById('mEs'); i.value = 'beautful'; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); });
await until(() => p.evaluate(() => !!document.querySelector('#mCheck [data-sug]')), 5000);
await p.evaluate(() => document.querySelector('#mCheck [data-sug]').click());
await until(() => p.evaluate(() => document.getElementById('pEs').textContent === 'beautiful' && document.getElementById('mEn').value), 8000);
check('Misspelled word: the suggestion opens its ticket', (await p.evaluate(() => document.getElementById('pEs').textContent)) === 'beautiful');
await p.click('#mAdd'); await until(async () => (await st()).done, 3000);
await p.evaluate(() => { document.getElementById('chIn').value = 'beautiful'; document.getElementById('chCheck').click(); });
s = await st();
check('Bonus right on the 1st try gives +5', s.chip === '17', s.chip);
for (const w of ['borrow', 'island', 'weather']) { await p.click('#dMore'); await addWord(w); await p.click('#mAdd'); await until(async () => (await st()).done, 3000); }
s = await st();
check('Five words: mission complete', s.mission && s.slots === 5 && /Mission complete/.test(s.head) && /done/.test(s.goal), JSON.stringify(s));
await p.screenshot({ path: OUT + '/vg-mission.png' });
// recent stamp speaks
await p.evaluate(() => { window.__said = []; document.querySelector('.wp-chip').click(); });
check('A recent stamp says its word', (await p.evaluate(() => window.__said[0])) === 'weather');
// reload keeps everything; dark and phone shots
await p.reload({ waitUntil: 'networkidle2' }); s = await st();
check('After reload: 5 words, mission done, streak 1', s.total === '5' && s.mission && s.streak === '1', JSON.stringify(s));
await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await addWord('weather');
await p.screenshot({ path: OUT + '/vg-dark.png' });
await p.evaluate(() => { const i = document.getElementById('mEs'); i.value = 'journey'; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); });
await wait(400);
check('Already in the library: says so', /already in your library/.test(await p.evaluate(() => document.getElementById('mCheck').textContent)));
await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
await p.setViewport({ width: 390, height: 844 });
await addWord('island'); await wait(300);
await p.evaluate(() => { const i = document.getElementById('mEs'); i.value = 'ocean'; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); });
await until(() => p.evaluate(() => document.getElementById('pEs').textContent === 'ocean' && document.getElementById('mEn').value), 8000);
check('Phone: no sideways scrolling', (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) === 0);
await p.screenshot({ path: OUT + '/vg-phone.png', fullPage: true });
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
await b.close(); process.exit(fails ? 1 : 0);

// Vocabulary · Add word: two big ways in (Say a word / Write a word), one word card, "Add to library", then added.
// Pretend spell checker, dictionary, translator and speech recognizer. Usage: node add-word.mjs <folder for screenshots>
import { launch } from './lib.mjs';
const OUT = process.argv[2] || '.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
async function until(fn, ms, step = 100) { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(step); } return null; }
const DEFS = { journey: 'an act of travelling from one place to another', beautiful: 'pleasing the senses or mind aesthetically', borrow: 'take and use something that belongs to someone else', island: 'a piece of land surrounded by water', weather: 'the state of the atmosphere at a place and time' };

const b = await launch();
async function open(lang, { phone = false, heard = [] } = {}) {
  const p = await b.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await p.setViewport(phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1100, height: 1000 });
  await p.evaluateOnNewDocument((lang, heard) => {
    try { if (!sessionStorage.getItem('t0')) { sessionStorage.setItem('t0', '1'); localStorage.clear(); localStorage.setItem('pewe-lang', lang); localStorage.setItem('pewe-theme', 'light'); } } catch (e) {}
    window.__said = [];
    speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 30); };
    class FakeSR { start() { setTimeout(() => { this.onresult && this.onresult({ results: [Object.assign(heard.map((t) => ({ transcript: t })), { isFinal: true })] }); this.onend && this.onend(); }, 300); } stop() {} abort() {} }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }, lang, heard);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    const json = (body) => r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    if (u.includes('languagetool.org')) {
      const text = new URLSearchParams(r.postData() || '').get('text') || '';
      return json({ matches: text === 'beautful' ? [{ offset: 0, length: 8, rule: { issueType: 'misspelling' }, replacements: [{ value: 'beautiful' }, { value: 'beautify' }] }] : [] });
    }
    if (u.includes('dictionaryapi.dev')) { const w = decodeURIComponent(u.split('/').pop()); return json([{ meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: DEFS[w] || 'something' }] }] }]); }
    if (u.includes('mymemory')) return json({ responseData: { translatedText: 'good' } });
    r.continue();
  });
  await p.goto('http://localhost:8000/vocabulary/', { waitUntil: 'networkidle2' });
  return p;
}
const st = (p) => p.evaluate(() => {
  const vis = (id) => !document.getElementById(id).classList.contains('hidden');
  return {
    tab: document.querySelector('.tab.active').textContent.trim(), first: document.querySelector('#vocabTabs .tab').textContent.trim(),
    today: document.getElementById('gToday').textContent, chip: document.getElementById('chipScore').textContent,
    ways: vis('awWays'), form: vis('mForm'), card: vis('mPreview'), done: vis('mDone'),
    word: document.getElementById('pEs').textContent, meaning: document.getElementById('mEn').value,
    add: document.getElementById('mAdd').textContent.trim(), doneText: document.getElementById('mDone').textContent.replace(/\s+/g, ' ').trim(),
    oldGame: !!document.querySelector('#mStamp, #mChallenge, #gRecent, #gSlots, .wp-stat, #pIpa, #mSuggest'),
    wordsOnScreen: document.querySelector('.aw').innerText
  };
});
async function write(p, w) {
  if (!(await st(p)).form) await p.click('#mWriteBtn');
  await p.evaluate((w) => { const i = document.getElementById('mEs'); i.value = w; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); }, w);
  await until(() => p.evaluate(() => !document.getElementById('mPreview').classList.contains('hidden') && document.getElementById('mEn').value), 8000);
}

// ---------- English, computer ----------
{
  const p = await open('en');
  let s = await st(p);
  check('Add word is the first tab and opens first', /Add word/.test(s.first) && /Add word/.test(s.tab), JSON.stringify([s.first, s.tab]));
  check('Start: two big buttons, Say a word and Write a word, no box yet', s.ways && !s.form && !s.card && /Say a word/.test(s.wordsOnScreen) && /Write a word/.test(s.wordsOnScreen), s.wordsOnScreen.replace(/\n/g, ' | ').slice(0, 90));
  check('No passport/stamp words and none of the old game parts', !/stamp|passport|mission|bonus/i.test(s.wordsOnScreen) && !s.oldGame);
  check('Small "Today 0/5" line', /^Today 0\/5$/.test(s.today.trim()), s.today);
  await p.screenshot({ path: OUT + '/aw-start.png' });
  await p.click('#mWriteBtn');
  s = await st(p);
  check('Write a word opens the box (and the button shows it is on)', s.form && (await p.evaluate(() => document.activeElement.id === 'mEs' && document.getElementById('mWriteBtn').getAttribute('aria-expanded') === 'true')));
  await write(p, 'journey');
  s = await st(p);
  check('Word card: word, Listen, meaning; the big buttons step aside', s.card && !s.ways && !s.form && s.word === 'journey' && s.meaning.includes('travelling'), JSON.stringify([s.word, s.meaning]));
  check('The button says "Add to library"', /^Add to library$/.test(s.add.replace(/^\W+/, '')), s.add);
  check('The word is read aloud once', (await p.evaluate(() => window.__said)).includes('journey'));
  await p.click('#mAdd'); await wait(150);
  s = await st(p);
  check('Added: "journey" is in your library, 1 word, Today 1/5, +5 points', s.done && /“journey” is in your library/.test(s.doneText) && /You have 1 word in your library/.test(s.doneText) && /Today 1\/5/.test(s.today) && s.chip === '5', s.doneText);
  await p.screenshot({ path: OUT + '/aw-added.png' });
  await p.click('#dMore');
  s = await st(p);
  check('Add another word: back to the two big buttons', s.ways && !s.form && !s.card && !s.done);
  // misspelled -> suggestion
  await p.click('#mWriteBtn');
  await p.evaluate(() => { const i = document.getElementById('mEs'); i.value = 'beautful'; i.dispatchEvent(new Event('input')); document.getElementById('mForm').requestSubmit(); });
  await until(() => p.evaluate(() => !!document.querySelector('#mCheck [data-sug]')), 5000);
  await p.evaluate(() => document.querySelector('#mCheck [data-sug]').click());
  await until(() => p.evaluate(() => document.getElementById('pEs').textContent === 'beautiful' && document.getElementById('mEn').value), 8000);
  check('Misspelled word: the suggestion opens its card', (await st(p)).word === 'beautiful');
  // Try another word goes back without adding
  await p.click('#mCancel');
  s = await st(p);
  check('Try another word: back to the start, nothing added', s.ways && !s.card && /Today 1\/5/.test(s.today));
  // three more words, then the goal message
  for (const w of ['beautiful', 'borrow', 'island', 'weather']) { await write(p, w); await p.click('#mAdd'); await wait(100); if (w !== 'weather') await p.click('#dMore'); }
  s = await st(p);
  check('Five words: "That\'s 5 new words today" and Today 5/5 ✓', /5 new words today/.test(s.doneText) && /Today 5\/5 ✓/.test(s.today), `${s.doneText} | ${s.today}`);
  await p.click('#dMore');
  await write(p, 'journey').catch(() => {});
  await wait(300);
  check('Already in the library: says so', /already in your library/.test(await p.evaluate(() => document.getElementById('mCheck').textContent)));
  await p.reload({ waitUntil: 'networkidle2' });
  s = await st(p);
  check('After reload: still Today 5/5', /Today 5\/5/.test(s.today), s.today);
  // Practise with flashcards opens Flashcards with the library
  await write(p, 'weather').catch(() => {});
  check('English: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- Spanish, phone, Say a word ----------
{
  const p = await open('es', { phone: true, heard: ['bueno', 'buenos'] });
  await p.tap('#mSayBtn');
  await wait(100);
  const listening = await p.$eval('#mSayBtn', (b) => ({ on: b.classList.contains('listening'), text: b.innerText.replace(/\s+/g, ' ').trim() }));
  check('Say a word: the button shows it is listening', listening.on && /Listening/.test(listening.text) && /Tap to stop/.test(listening.text), listening.text);
  await p.waitForSelector('#mCheck .heard-pick', { timeout: 5000 });
  const picks = await p.$$eval('#mCheck .heard-pick', (x) => x.map((e) => e.dataset.w));
  check('"Did you say": bueno, buenos', picks.join(',') === 'bueno,buenos', picks.join(','));
  check('After listening the Say button is back to normal', await p.$eval('#mSayBtn', (b) => !b.classList.contains('listening') && /Say a word/.test(b.innerText)));
  await p.tap('#mCheck .heard-pick');
  await until(() => p.evaluate(() => !document.getElementById('mPreview').classList.contains('hidden') && document.getElementById('mEn').value), 8000);
  let s = await st(p);
  check('Spanish card: bueno → good', s.word === 'bueno' && s.meaning === 'good', JSON.stringify([s.word, s.meaning]));
  check('On a phone the keyboard does not pop up over "Add to library"', await p.evaluate(() => document.activeElement.id !== 'mEn'));
  const fits = await p.evaluate(() => { const r = document.getElementById('mAdd').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.width > 200; });
  check('Phone: no sideways scrolling, "Add to library" is wide', fits);
  await p.screenshot({ path: OUT + '/aw-phone-card.png', fullPage: true });
  await p.tap('#mAdd'); await wait(150);
  s = await st(p);
  check('Spanish: added, "bueno" is in your library', /“bueno” is in your library/.test(s.doneText), s.doneText);
  // Write a word in Spanish has the accent keys
  await p.tap('#dMore'); await p.tap('#mWriteBtn');
  const keys = await p.$$eval('#mForm .accent-keys button', (x) => x.map((e) => e.textContent).join(''));
  check('Write a word (Spanish): á é í ó ú ü ñ ¿ ¡ keys under the box', keys === 'áéíóúüñ¿¡', keys);
  check('Spanish: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- My library's "Add" button opens Write a word ----------
{
  const p = await open('en');
  await p.click('.tab[data-tab="library"]');
  await p.click('#libAdd');
  const s = await st(p);
  check('My library → Add: opens Add word with the box ready', /Add word/.test(s.tab) && s.form && (await p.evaluate(() => document.activeElement.id === 'mEs')));
  await p.close();
}
await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

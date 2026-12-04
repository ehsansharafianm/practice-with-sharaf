// Reading aloud on iPhone, with a pretend speech voice that has Safari's iPhone bugs:
//   - a "speak" that comes right after a "stop" is dropped (nothing is heard);
//   - with the "badvoice" setting, any chosen voice stays silent (only the default voice works).
// Checks the Vocabulary "Listen" button after "Say a word", Dictation and Pronunciation, and the "No sound?" tip.
// Usage: node iphone-sound.mjs
import { launch } from './lib.mjs';
const BASE = 'http://localhost:8000/';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await launch();
async function page(path, { iphone = true, badvoice = false, lang = 'es', tipSeen = false } = {}) {
  const p = await b.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  if (iphone) await p.setUserAgent(IPHONE);
  await p.evaluateOnNewDocument((badvoice, lang, tipSeen) => {
    localStorage.setItem('pewe-lang', lang);
    if (tipSeen) localStorage.setItem('pewe-sound-tip', '1');
    window.__heard = []; // what the learner would really hear
    const voices = [{ name: 'Mónica', lang: 'es-ES', localService: true, default: true }, { name: 'Samantha', lang: 'en-US', localService: true, default: false }];
    let lastCancel = -1e9, speaking = null;
    const ss = {
      speaking: false, pending: false, paused: false,
      getVoices: () => voices, addEventListener() {}, removeEventListener() {},
      resume() { this.paused = false; },
      pause() { this.paused = true; },
      cancel() { lastCancel = performance.now(); if (speaking) { const u = speaking; speaking = null; this.speaking = false; u.onend && u.onend({}); } },
      speak(u) {
        window.__lastSpeakAt = performance.now(); // iPhone: any word playing (even silent) blocks the microphone for a moment
        const dropped = performance.now() - lastCancel < 100;            // iPhone bug 1
        const silentVoice = badvoice && u.voice;                         // iPhone bug 2
        if (dropped || silentVoice) return;
        speaking = u; this.speaking = true;
        setTimeout(() => {
          if (speaking !== u) return;
          if (u.volume !== 0 && !window.__micHeldBy) window.__heard.push(u.text); // iPhone: speaker quiet while the mic is held
          u.dispatchEvent(new Event('start')); u.onstart && u.onstart({});
          setTimeout(() => { if (speaking === u) { speaking = null; ss.speaking = false; u.onend && u.onend({}); } }, 200);
        }, 30);
      }
    };
    Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
    window.SpeechSynthesisUtterance = class extends EventTarget { constructor(t) { super(); this.text = t; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; } };
    // "Say a word" hears "bueno"
    // Like an iPhone: after hearing, it never says it has stopped (stop() does nothing) and keeps holding the
    // microphone until abort(); a second listener gets nothing while it is held.
    const WORDS = lang === 'es' ? ['bueno', 'casa', 'perro'] : ['hello', 'house', 'dog'];
    let n = 0;
    class FakeSR {
      start() {
        const blocked = performance.now() - (window.__lastSpeakAt || -1e9) < 600 || (window.__micHeldBy && window.__micHeldBy !== this);
        window.__micBlocked = blocked;
        if (blocked) { setTimeout(() => this.onend && this.onend(), 200); return; }
        window.__micHeldBy = this;
        const w = WORDS[n++ % WORDS.length];
        setTimeout(() => this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: w }], { isFinal: true })] }), 200);
      }
      stop() { /* an iPhone may never answer this */ }
      abort() { if (window.__micHeldBy === this) window.__micHeldBy = null; this.onend && this.onend(); }
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }, badvoice, lang, tipSeen);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (u.includes('languagetool.org')) return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"matches":[]}' });
    if (u.includes('mymemory') || u.includes('dictionaryapi')) return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"responseData":{"translatedText":"good"},"matches":[]}' });
    r.continue();
  });
  await p.goto(BASE + path, { waitUntil: 'networkidle0' });
  return p;
}
const heard = (p) => p.evaluate(() => window.__heard.slice());

for (const badvoice of [false, true]) {
  const tag = badvoice ? ' (voice that stays silent)' : '';
  // Vocabulary: Say a word -> pick "bueno" -> Listen
  const p = await page('vocabulary/', { badvoice });
  await p.tap('#mSayBtn'); // the first tap on the page
  const got = await p.waitForSelector('#mCheck .heard-pick', { timeout: 5000 }).then(() => true, () => false);
  check(`iPhone: "Say a word" as the very first tap hears the word (no voice playing over the microphone)${tag}`, got && !(await p.evaluate(() => window.__micBlocked)), got ? '' : await p.evaluate(() => document.getElementById('mCheck').textContent.replace(/\s+/g, ' ').trim()));
  await p.tap('#mCheck .heard-pick');
  await p.waitForFunction(() => !document.getElementById('mPreview').classList.contains('hidden'), { timeout: 8000 });
  await wait(400);
  await p.evaluate(() => { window.__heard = []; });
  await p.tap('#pSay');
  await wait(badvoice ? 2800 : 900);
  let h = await heard(p);
  check(`Vocabulary on iPhone: "Listen" after "Say a word" is heard${tag}`, h.includes('bueno'), JSON.stringify(h));
  await p.evaluate(() => { window.__heard = []; });
  await p.tap('#pSay'); await wait(80); await p.tap('#pSlow');
  await wait(badvoice ? 2800 : 900);
  h = await heard(p);
  check(`…tapping "Listen" then "Slowly" quickly: the second one is heard${tag}`, h.includes('bueno'), JSON.stringify(h));
  const tip = await p.$eval('.sound-tip', (e) => e.textContent).catch(() => '');
  check(`…the "No sound?" tip shows${tag}`, /silent mode/.test(tip), tip.slice(0, 60));
  // a second word with "Say a word"
  await p.tap('#mCancel');
  await p.tap('#mSayBtn');
  const second = await p.waitForSelector('#mCheck:not(.hidden) .heard-pick', { visible: true, timeout: 6000 }).then(() => p.$eval('#mCheck .heard-pick', (b) => b.dataset.w), () => '');
  check(`iPhone: a second "Say a word" hears the next word${tag}`, second === 'casa', second || await p.evaluate(() => document.getElementById('mCheck').textContent.replace(/\s+/g, ' ').trim()));
  await p.tap('#mCheck .heard-pick');
  await p.waitForFunction(() => !document.getElementById('mPreview').classList.contains('hidden'), { timeout: 8000 });
  await wait(600); await p.evaluate(() => { window.__heard = []; });
  await p.tap('#pSay'); await wait(badvoice ? 2800 : 1200);
  check(`…and its "Listen" is heard too${tag}`, (await heard(p)).includes('casa'), JSON.stringify(await heard(p)));
  check(`Vocabulary: no page errors${tag}`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}
// The tip shows only once when sound works
{
  const p = await page('vocabulary/', { tipSeen: true });
  await p.tap('#mSayBtn');
  await p.waitForSelector('#mCheck .heard-pick', { timeout: 5000 });
  await p.tap('#mCheck .heard-pick');
  await p.waitForFunction(() => !document.getElementById('mPreview').classList.contains('hidden'), { timeout: 8000 });
  await p.tap('#pSay'); await wait(900);
  check('The tip is not shown again once seen (when the voice works)', !(await p.$('.sound-tip')));
  await p.close();
}
// Not on iPhone: nothing changes, no tip
{
  const p = await page('vocabulary/', { iphone: false });
  check('On a computer the browser voice is left as it is', await p.evaluate(() => /dropped/.test(window.speechSynthesis.speak.toString())));
  await p.close();
}
// Dictation and Pronunciation read aloud on iPhone too
{
  const p = await page('dictation/', { lang: 'en' });
  await p.evaluate(() => { window.__heard = []; });
  await p.type('#newWord', 'water');
  await p.tap('#learnStart');
  await p.waitForFunction(() => !document.getElementById('learnRun').classList.contains('hidden'), { timeout: 8000 });
  await wait(500);
  await p.evaluate(() => { window.__heard = []; });
  await p.tap('#learnSpeak'); await wait(900);
  const h = await heard(p);
  check('Dictation on iPhone: "Listen" reads the word aloud', h.length > 0, JSON.stringify(h));
  check('Dictation: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}
await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

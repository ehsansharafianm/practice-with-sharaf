// "Say a word" with a pretend speech recognizer that behaves like the different browsers:
//   chrome     partial words, then a final answer with alternatives, then it ends
//   iphone     partial words only, then it ends without a final answer
//   stuck      partial words, then it never ends, not even when asked to stop (seen on iPhones)
//   dictation  error "service-not-allowed" (iPhone with Dictation switched off)
//   none       no speech recognition at all (an in-app browser)
// Checked on Vocabulary (Spanish and English) and Pronunciation. Usage: node microphone.mjs
import { launch } from './lib.mjs';
const BASE = 'http://localhost:8000/';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

const b = await launch();
async function run({ page, lang, mode, word, iphone }) {
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  if (iphone) await p.setUserAgent(IPHONE);
  await p.evaluateOnNewDocument((lang, mode, word) => {
    localStorage.setItem('pewe-lang', lang);
    window.speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 20);
    if (mode === 'none') { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
    const res = (items, final) => { const r = items.map((t) => ({ transcript: t, confidence: final ? 0.9 : 0 })); r.isFinal = final; return r; };
    class FakeSR {
      start() {
        window.__starts = (window.__starts || 0) + 1;
        const say = (t, ev) => setTimeout(ev, t);
        if (mode === 'dictation') { say(100, () => { this.onerror && this.onerror({ error: 'service-not-allowed' }); this.onend && this.onend(); }); return; }
        const part = word.slice(0, Math.ceil(word.length / 2));
        say(300, () => this.onresult && this.onresult({ resultIndex: 0, results: [res([part], false)] }));
        say(500, () => this.onresult && this.onresult({ resultIndex: 0, results: [res([word], false)] }));
        if (mode === 'chrome') say(800, () => { this.onresult && this.onresult({ resultIndex: 0, results: [res([word, word + 's', 'el ' + word], true)] }); this.onend && this.onend(); });
        if (mode === 'iphone') say(900, () => this.onend && this.onend());
        // 'stuck': nothing more, ever
      }
      stop() { window.__stops = (window.__stops || 0) + 1; if (mode !== 'stuck') setTimeout(() => this.onend && this.onend(), 50); }
      abort() { this.stop(); }
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }, lang, mode, word);
  await p.goto(BASE + page, { waitUntil: 'networkidle0' });
  const [btnSel, boxSel] = page === 'vocabulary/' ? ['#mSayBtn', '#mCheck'] : ['#wordSay', '#spellBox'];
  const t0 = Date.now();
  await p.click(btnSel);
  const done = await p.waitForFunction((btnSel, boxSel) => {
    const box = document.querySelector(boxSel), btn = document.querySelector(btnSel);
    const msg = (document.getElementById('mMsg') || {}).textContent || '';
    return (box && !box.classList.contains('hidden') && box.textContent.trim() && !/Listening/.test(btn.textContent)) || msg.trim();
  }, { timeout: 8000, polling: 50 }, btnSel, boxSel).then(() => true, () => false);
  const out = await p.evaluate((btnSel, boxSel) => ({
    box: document.querySelector(boxSel).textContent.replace(/\s+/g, ' ').trim(),
    msg: ((document.getElementById('mMsg') || {}).textContent || '').trim(),
    btn: document.querySelector(btnSel).textContent.trim(),
    picks: [...document.querySelectorAll(boxSel + ' .heard-pick, ' + boxSel + ' [data-w]')].map((x) => x.dataset.w)
  }), btnSel, boxSel);
  out.secs = ((Date.now() - t0) / 1000).toFixed(1);
  out.errs = errs;
  await p.close();
  return { done, ...out };
}

for (const [page, lang, word] of [['vocabulary/', 'es', 'bueno'], ['vocabulary/', 'en', 'hello'], ['pronunciation/', 'en', 'water']]) {
  const name = `${page.replace('/', '')} (${lang})`;
  let r = await run({ page, lang, mode: 'chrome', word });
  check(`${name} Chrome: "${word}" offered, with other guesses`, r.done && r.picks[0] === word && r.picks.length >= 2, r.picks.join(', '));
  r = await run({ page, lang, mode: 'iphone', word, iphone: true });
  check(`${name} iPhone, no final answer: "${word}" still offered`, r.done && r.picks[0] === word, `${r.picks.join(', ') || r.box.slice(0, 80)} (${r.secs} s)`);
  r = await run({ page, lang, mode: 'stuck', word, iphone: true });
  check(`${name} iPhone that never stops: "${word}" offered within 4 s, button back`, r.done && r.picks[0] === word && +r.secs < 4 && !/Listening/.test(r.btn), `${r.picks.join(', ') || r.box.slice(0, 80)} (${r.secs} s, button "${r.btn}")`);
  r = await run({ page, lang, mode: 'dictation', word, iphone: true });
  check(`${name} iPhone with Dictation off: says how to turn it on`, r.done && /Enable Dictation/.test(r.box + r.msg), (r.box + r.msg).slice(0, 110));
  const all = [];
  for (const m of ['chrome', 'iphone', 'stuck']) all.push(...(await run({ page, lang, mode: m, word })).errs);
  check(`${name}: no page errors`, all.length === 0, all.join(' | '));
}
const none = await run({ page: 'vocabulary/', lang: 'es', mode: 'none', word: 'bueno', iphone: true });
check('iPhone browser without speech recognition: "open the site in Safari"', /Safari/.test(none.msg + none.box), (none.msg + none.box).slice(0, 110));

// The check page (check/): every button writes to the log, on a pretend iPhone
{
  const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setUserAgent(IPHONE);
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('pewe-lang', 'en');
    class FakeSR { start() { setTimeout(() => { this.onstart && this.onstart(); this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'hello' }], { isFinal: true })] }); this.onend && this.onend(); }, 200); } stop() {} abort() {} addEventListener() {} }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  });
  await p.goto(BASE + 'check/', { waitUntil: 'networkidle0' });
  for (const sel of ['[data-play="A"]', '[data-play="B"]', '[data-play="C"]', '[data-listen="1"]', '[data-listen="2"]', '[data-listen="3"]']) { await p.click(sel); await new Promise((r) => setTimeout(r, 400)); }
  await new Promise((r) => setTimeout(r, 2500));
  const log = await p.$eval('#ckLog', (e) => e.textContent);
  const info = await p.$eval('#ckInfo', (e) => e.textContent);
  { const want = ['A: tap', 'B: tap', 'C: tap', '1: result "hello"', '2: heard "hello"', '3: heard "hello"']; const miss = want.filter((x) => !log.includes(x)); check('Check page: A, B, C, 1, 2, 3 all write to the log', !miss.length, miss.length ? 'missing: ' + miss.join(', ') : ''); }
  check('Check page: shows the device facts', /iPhone\/iPad: yes/.test(info) && /Speech recognition: yes/.test(info), info.split('\n')[1]);
  check('Check page: no page errors', errs.length === 0, errs.join(' | '));
  await p.close();
}

await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

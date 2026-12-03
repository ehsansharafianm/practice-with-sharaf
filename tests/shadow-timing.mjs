// Shadowing · sentence timing, with a pretend YouTube player and pretend captions (no network needed):
// sentence edges, sound kept off until the sentence starts, the "fix this sentence" buttons (kept after a reload
// and when the captions are loaded again), and old saved videos being timed again with their scores kept.
// Usage: node shadow-timing.mjs
import { launch } from './lib.mjs';
const BASE = 'http://localhost:8000/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const until = async (p, fn, ms = 8000) => p.waitForFunction(fn, { timeout: ms, polling: 50 }).then(() => true, () => false);

// A pretend YouTube player. Like the real one sometimes does, it lands 0.6 s BEFORE the asked time after a jump.
// It writes down every 10 ms whether the sound was on, so the test can see what the learner would hear.
const FAKE_YT = `
window.YT = { Player: class {
  constructor(el, opts) {
    this.t = 0; this.state = -1; this.muted = false; this.rate = 1; this.target = 0; this.log = []; window.__yt = this;
    setInterval(() => { if (this.state !== 1) return; const now = performance.now(); this.t += (now - this.last) / 1000 * this.rate; this.last = now;
      this.log.push({ t: this.t, muted: this.muted, target: this.target }); }, 10);
    setTimeout(() => opts.events.onReady({ target: this }), 10);
  }
  seekTo(x) { this.target = x; this.t = Math.max(0, x - 0.6); }
  playVideo() { this.state = 1; this.last = performance.now(); }
  pauseVideo() { this.state = 2; }
  getCurrentTime() { return this.t; } getPlayerState() { return this.state; }
  mute() { this.muted = true; } unMute() { this.muted = false; } isMuted() { return this.muted; }
  setPlaybackRate(r) { this.rate = r; } cueVideoById() {} getVideoData() { return { title: 'Pretend video' }; }
} };
if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();`;

// Pretend captions from the caption helper: one piece per word, timed from the speech.
const SAY = {
  en: [[1.0, 'Hello there, my good friend.'], [4.0, 'This is the second sentence here.'], [8.0, 'And here comes the third one.'], [12.0, 'The fourth is the last one.']],
  es: [[1.0, 'Hola, ¿qué tal estás hoy?'], [4.0, 'Esta es la segunda frase aquí.'], [8.0, 'Y aquí viene la tercera.'], [12.0, 'La cuarta es la última.']]
};
const captions = (lang) => {
  const words = [];
  SAY[lang].forEach(([t0, s]) => s.split(' ').forEach((w, i) => words.push({ t: Math.round((t0 + i * 0.3) * 100) / 100, d: 0.25, w })));
  return { id: 'abcdefghijk', title: 'Pretend video', lang, auto: false, timing: 'speech', matched: 0.95, duration: 60, total: words.length, from: 0, to: 60, words };
};

const browser = await launch();
async function page(lang, store) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 1100, height: 1000 });
  p.errors = []; p.capCalls = 0;
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.evaluateOnNewDocument((lang, store) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('pewe-lang', lang === 'busy' ? 'en' : lang);
      if (store) localStorage.setItem(lang === 'es' ? 'shadowing-v1-es' : 'shadowing-v1', JSON.stringify(store));
    }
    window.speechSynthesis.speak = (u) => setTimeout(() => u.onend && u.onend(), 30);
  }, lang, store || null);
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('https://www.youtube.com/iframe_api')) return r.respond({ status: 200, contentType: 'text/javascript', body: FAKE_YT });
    if (/^https:\/\/i\.ytimg\.com\//.test(u)) return r.respond({ status: 200, contentType: 'image/png', body: '' });
    if (u.startsWith('http://127.0.0.1:8787/captions')) {
      p.capCalls++;
      if (lang === 'busy') return r.respond({ status: 429, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'busy', message: 'Too many videos in a short time. Please wait a minute and try again.' }) });
      return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(captions(lang)) });
    }
    r.continue();
  });
  await p.goto(BASE + 'shadowing/', { waitUntil: 'networkidle0' });
  return p;
}
const sents = (p) => p.evaluate(() => window.__peweShadowTest.video().sents.map((s) => ({ ...s })));
const loadLink = async (p, from = '') => {
  await p.evaluate((from) => { document.getElementById('vLink').value = 'https://www.youtube.com/watch?v=abcdefghijk'; document.getElementById('vFrom').value = from; document.getElementById('vForm').requestSubmit(); }, from);
  return until(p, () => !document.getElementById('vRun').classList.contains('hidden') && window.__yt);
};

for (const lang of ['en', 'es']) {
  const p = await page(lang);
  check(`${lang}: video loads with its sentences`, await loadLink(p));
  let s = await sents(p);
  const firstWord = SAY[lang].map(([t]) => t);
  const lastWordEnd = SAY[lang].map(([t, x]) => t + (x.split(' ').length - 1) * 0.3 + 0.25);
  check(`${lang}: 4 sentences, split at the full stops`, s.length === 4 && s[1].text === SAY[lang][1][1], s.map((x) => x.text).join(' | '));
  const edgesOk = s.every((x, k) => x.start <= firstWord[k] - 0.05 && x.start >= firstWord[k] - 0.26 && x.end >= lastWordEnd[k] - 0.001 && (k === 3 || x.end <= firstWord[k + 1] - 0.05));
  check(`${lang}: each sentence starts just before its first word and ends before the next one`, edgesOk, s.map((x) => `${x.start.toFixed(2)}–${x.end.toFixed(2)}`).join(', '));

  if (lang === 'en') {
    // Speaker: the player lands 0.6 s early; nothing before the sentence may be heard
    await p.evaluate(() => { window.__yt.log = []; document.getElementById('vPlay').click(); });
    await until(p, () => window.__yt.state === 2, 10000);
    const log = await p.evaluate(() => window.__yt.log);
    const from = s[0].start;
    const heardEarly = log.filter((x) => !x.muted && x.t < from - 0.1);
    const heardSentence = log.filter((x) => !x.muted && x.t >= from && x.t < s[0].end - 0.2).length;
    check('Player starts 0.6 s early: the sound stays off until the sentence starts', heardEarly.length === 0 && log.some((x) => x.muted), `${heardEarly.length} early moments heard; ${log.filter((x) => x.muted).length} kept silent`);
    check('…and the sentence itself is heard, sound back on at the end', heardSentence > 20 && !(await p.evaluate(() => window.__yt.muted)), `${heardSentence} moments heard`);

    // The fix box
    await p.click('#vFixBox summary');
    const note0 = await p.$eval('#vFixNote', (e) => e.textContent);
    check('Fix box shows the sentence times', /^Plays 0:00\.\d to 0:0\d\.\d$/.test(note0), note0);
    await p.click('[data-fix="s-"]'); await wait(100);
    let s2 = await sents(p);
    check('Start ◀ Earlier: 0.25 s earlier, and it plays at once', Math.abs(s2[0].start - (s[0].start - 0.25)) < 0.011 && (await p.evaluate(() => window.__yt.state === 1)), `${s[0].start.toFixed(2)} → ${s2[0].start.toFixed(2)}`);
    check('Note says "changed by you", Reset is on', /changed by you/.test(await p.$eval('#vFixNote', (e) => e.textContent)) && !(await p.$eval('#vFixReset', (b) => b.disabled)));
    await p.click('[data-fix="e+"]'); await wait(100);
    s2 = await sents(p);
    check('End Later ▶: 0.25 s later', Math.abs(s2[0].end - (s[0].end + 0.25)) < 0.011, `${s[0].end.toFixed(2)} → ${s2[0].end.toFixed(2)}`);
    await p.click('[data-fix="reset"]'); await wait(100);
    s2 = await sents(p);
    check('Reset: back to the caption times', Math.abs(s2[0].start - s[0].start) < 0.011 && Math.abs(s2[0].end - s[0].end) < 0.011);
    await p.click('[data-fix="s-"]'); await wait(50);
    await p.click('[data-fix="join"]'); await wait(100);
    s2 = await sents(p);
    check('Join with next: two sentences become one', s2.length === 3 && s2[0].text === SAY.en[0][1] + ' ' + SAY.en[1][1] && Math.abs(s2[0].end - s[1].end) < 0.011, s2[0].text);
    check('The table shows 3 sentences', (await p.$$eval('#vTable tbody tr', (r) => r.length)) === 3);

    // Kept after a reload (from My videos)
    await p.reload({ waitUntil: 'networkidle0' });
    await p.waitForSelector('.vl-item [data-vact="go"]', { timeout: 5000 });
    const callsBefore = p.capCalls;
    await p.click('.vl-item [data-vact="go"]');
    await until(p, () => !document.getElementById('vRun').classList.contains('hidden'));
    let s3 = await sents(p);
    check('After a reload: the joined sentence and earlier start are kept', s3.length === 3 && Math.abs(s3[0].start - (s[0].start - 0.25)) < 0.011 && s3[0].text === s2[0].text, `${s3.length} sentences, start ${s3[0].start.toFixed(2)}`);
    check('A video saved with the new timing opens without loading the captions again', p.capCalls === callsBefore);
    // Kept when the captions are loaded again (same link with a time range)
    await p.click('#vChange');
    check('Loading the captions again (From 0:00)', await loadLink(p, '0:00'));
    s3 = await sents(p);
    check('…the fixes are put back on the fresh captions', s3.length === 3 && Math.abs(s3[0].start - (s[0].start - 0.25)) < 0.011 && s3[0].text === s2[0].text, `${s3.length} sentences, start ${s3[0].start.toFixed(2)}`);
  }
  check(`${lang}: no page errors`, p.errors.length === 0, p.errors.join(' | '));
  await p.browserContext().close();
}

// A video saved before this change (no timing version, older times): timed again on opening, scores kept
{
  const old = SAY.en.map(([t, text]) => ({ text, start: t + 0.9, end: t + 2.0 }));
  const store = { sentences: [], days: {}, videos: [{ id: 'abcdefghijk', title: 'Pretend video', auto: false, i: 1, at: Date.now(), added: '2026-11-01', rounds: 1, bestAvg: null, duration: 60, span: { from: 0, to: null }, part: 0, parts: {}, sents: old, results: [{ pct: 90 }, { pct: 70 }, null, null] }] };
  const p = await page('en', store);
  await p.waitForSelector('.vl-item [data-vact="go"]', { timeout: 5000 });
  await p.click('.vl-item [data-vact="go"]');
  await until(p, () => !document.getElementById('vRun').classList.contains('hidden'));
  const v = await p.evaluate(() => { const v = window.__peweShadowTest.video(); return { tv: v.tv, i: v.i, starts: v.sents.map((s) => s.start), res: v.results.map((r) => (r ? r.pct : null)) }; });
  check('Old saved video: captions loaded again with the new timing', p.capCalls === 1 && v.tv === 2 && Math.abs(v.starts[0] - 0.75) < 0.011, `starts ${v.starts.map((x) => x.toFixed(2)).join(', ')}`);
  check('…same place and the scores kept', v.i === 1 && v.res[0] === 90 && v.res[1] === 70 && v.res[2] === null, JSON.stringify(v));
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('shadowing-v1')).videos[0].tv);
  check('…and saved, so it is not done again', saved === 2);
  check('Old video: no page errors', p.errors.length === 0, p.errors.join(' | '));
  await p.browserContext().close();
}

// The caption helper's fair-use limit: a clear message and a Try again button
{
  const p = await page('busy');
  await loadLink(p);
  const box = await p.$eval('#vErr', (e) => ({ shown: !e.classList.contains('hidden'), text: e.textContent }));
  check('Caption helper busy: clear "wait a minute" message with Try again', box.shown && /Too many videos/.test(box.text) && /Try again/.test(box.text), box.text.replace(/\s+/g, ' ').slice(0, 90));
  await p.browserContext().close();
}

await browser.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

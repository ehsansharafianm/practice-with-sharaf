/* Caption helper for Sharaf Language Lab (Cloudflare Worker).
 *
 * The website cannot read YouTube captions itself (the browser blocks it), so it asks this helper:
 *   GET /captions?v=<YouTube link or video id>&lang=en|es   (default en)
 *   optional &from=<seconds>&to=<seconds>: only the captions in this part of the video (for long videos)
 * Answer (JSON):
 *   { id, title, lang, auto, timing, matched, duration, total, from, to, words: [{ t, d, w }] }
 *     t = start (seconds), d = length (seconds), w = text; duration = video length (seconds); total = all caption pieces
 *     timing = "speech": one piece per word, timed from the speech (see below); "line": one piece per caption line
 *     matched = share of words that got their time straight from the speech (0..1)
 *   or { error: "no-captions" | "not-found" | "blocked" | "bad-link" | "failed" | "busy", message }
 *   ("busy": more than 20 new videos a minute from one visitor; see FairUse and FAIR_USE in wrangler.toml)
 *
 * Captions in the asked language only (English or Spanish). Captions written by people are preferred over automatic ones.
 * People-made captions have the right words and punctuation but only a start time per line; YouTube's automatic
 * captions know when each word is spoken. When a video has both, each word of the people-made captions gets the time
 * of the same word in the automatic captions, so sentences start and end where they are really said.
 * This uses YouTube's own (unofficial) player address, the same one the YouTube Android app uses,
 * so it can stop working if YouTube changes it. The website then falls back to pasting the transcript.
 */

const ALLOWED_ORIGINS = [
  'https://ehsansharafianm.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000'
];

const ANDROID = { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34, hl: 'en', gl: 'US' };
const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const json = (body, status = 200, extra = {}) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', ...extra } });

    if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'captions' });
    if (url.pathname !== '/captions') return json({ error: 'not-found', message: 'Unknown address.' }, 404);

    const id = videoId(url.searchParams.get('v') || '');
    const lang = LANGS[url.searchParams.get('lang')] ? url.searchParams.get('lang') : 'en';
    if (!id) return json({ error: 'bad-link', message: 'This does not look like a YouTube link.' }, 400);

    // A part of the video only (seconds); no from/to = the whole video
    const num = (k) => { const x = parseFloat(url.searchParams.get(k)); return Number.isFinite(x) && x >= 0 ? x : null; };
    const from = num('from'), to = num('to');
    const part = (full) => {
      const words = full.words.filter((w) => (from === null || w.t + (w.d || 0) > from) && (to === null || w.t < to));
      return { ...full, total: full.words.length, from, to, words };
    };

    // Same video again within a day (any part of it): the full captions come from Cloudflare's cache.
    const cache = caches.default;
    const cacheKey = new Request(`https://captions.cache/v3/${lang}/${id}`);
    const hit = await cache.match(cacheKey);
    if (hit) return json(part(await hit.json()), 200, { 'X-Cache': 'hit' });

    // A fair-use limit per visitor (IP address) for new caption requests: 20 a minute is far more than practising
    // needs (a long video asks for one 10-minute part at a time), but stops scripts from using up the free plan or
    // getting the helper blocked by YouTube. Videos already in the cache above do not count.
    // Counted exactly by a small Durable Object per visitor (FairUse, below). If the counter cannot be reached,
    // the request goes through: a learner is never blocked by mistake.
    if (env && env.FAIR_USE) {
      const who = request.headers.get('CF-Connecting-IP') || 'unknown';
      let busy = false;
      try { busy = (await env.FAIR_USE.get(env.FAIR_USE.idFromName(who)).fetch('https://fair-use/hit')).status === 429; } catch (e) { busy = false; }
      if (busy) return json({ error: 'busy', message: 'Too many videos in a short time. Please wait a minute and try again.' }, 429, { 'Retry-After': '60' });
    }

    try {
      const result = await getCaptions(id, lang);
      if (result.error) return json(result, result.error === 'not-found' ? 404 : 422);
      ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(result), { headers: { 'Cache-Control': 'max-age=86400' } })));
      return json(part(result));
    } catch (e) {
      return json({ error: 'failed', message: 'Could not get the captions right now. Please paste the transcript instead.', detail: String(e && e.message || e) }, 502);
    }
  }
};

// The fair-use counter: one per visitor. Keeps the times of the last minute's new caption requests in memory
// (if Cloudflare restarts it, the count simply starts again). 429 = over the limit.
export class FairUse {
  constructor() { this.hits = []; }
  async fetch() {
    const now = Date.now();
    this.hits = this.hits.filter((t) => now - t < FAIR_WINDOW_MS);
    if (this.hits.length >= FAIR_LIMIT) return new Response('busy', { status: 429 });
    this.hits.push(now);
    return new Response('ok');
  }
}
const FAIR_LIMIT = 20, FAIR_WINDOW_MS = 60000;

// Accepts youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, /live/ID, or the bare 11-character id.
export function videoId(s) {
  s = String(s).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return ''; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/) || [])[1] || '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}

async function playerResponse(id) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ANDROID_UA, 'Accept-Language': 'en-US,en;q=0.9' },
    body: JSON.stringify({ context: { client: ANDROID }, videoId: id, contentCheckOk: true, racyCheckOk: true })
  });
  if (!res.ok) throw new Error('player ' + res.status);
  return res.json();
}

const LANGS = { en: { name: 'English', best: /^en(-US)?$/i }, es: { name: 'Spanish', best: /^es(-ES)?$/i } };

async function getCaptions(id, lang = 'en') {
  const L = LANGS[lang];
  const p = await playerResponse(id);
  const status = (p.playabilityStatus || {}).status;
  if (status === 'ERROR') return { error: 'not-found', message: 'This video was not found. Check the link.' };
  if (status === 'LOGIN_REQUIRED' && !p.captions) return { error: 'blocked', message: 'YouTube did not allow the captions to be read right now. Please paste the transcript instead.' };
  const tracks = (((p.captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks) || [];
  const en = tracks.filter((t) => new RegExp('^' + lang + '\\b', 'i').test(t.languageCode || ''));
  if (!en.length) {
    return tracks.length
      ? { error: 'no-captions', none: false, message: `This video has captions, but not in ${L.name}.` }
      : { error: 'no-captions', none: true, message: 'YouTube has no captions for this video, not even automatic ones, so there are no sentences to find. This often happens with Shorts and short clips.' };
  }
  // people-made captions first, then automatic ones; en-US / es-ES before other kinds of the language
  const score = (t) => (t.kind === 'asr' ? 0 : 10) + (L.best.test(t.languageCode) ? 2 : 0);
  const track = en.sort((a, b) => score(b) - score(a))[0];
  let words = await trackWords(track);
  if (!words) return { error: 'blocked', message: 'YouTube did not send the captions right now. Please paste the transcript instead.' };
  if (!words.length) return { error: 'no-captions', message: 'The captions of this video are empty.' };
  // Word times from the speech: from the automatic captions of the same language, when there are some.
  let timing = 'line', matched = 0;
  const asr = track.kind === 'asr' ? track : en.filter((t) => t.kind === 'asr').sort((a, b) => score(b) - score(a))[0];
  if (asr) {
    const spoken = track === asr ? words : await trackWords(asr).catch(() => null);
    if (spoken && spoken.length) {
      const timed = track === asr ? spokenWords(spoken).map((x) => ({ t: x.t, w: x.w, from: true })) : timeWords(lineWords(words), spokenWords(spoken));
      if (timed.length) {
        matched = round(timed.filter((x) => x.from).length / timed.length);
        if (track === asr || matched >= 0.3) { words = withLengths(timed); timing = 'speech'; }
      }
    }
  }
  return {
    id,
    title: ((p.videoDetails || {}).title) || '',
    duration: +((p.videoDetails || {}).lengthSeconds || 0) || (words.length ? Math.ceil(words[words.length - 1].t + words[words.length - 1].d) : 0),
    lang: track.languageCode,
    auto: track.kind === 'asr',
    timing,
    matched,
    words
  };
}

// One caption track -> pieces [{t, d, w}]; null when YouTube sent nothing.
async function trackWords(track) {
  const base = track.baseUrl.replace(/&fmt=[^&]*/g, '');
  const get = async (fmt) => {
    const res = await fetch(base + (fmt ? '&fmt=' + fmt : ''), { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-US,en;q=0.9' } });
    return res.ok ? (await res.text()).trim() : '';
  };
  // json3 first; YouTube sometimes sends it empty, so then try again and fall back to the srv3 (XML) format
  let text = await get('json3');
  if (!text) text = await get('json3');
  if (text) return wordsFromJson3(JSON.parse(text));
  const xml = (await get('srv3')) || (await get(''));
  return xml ? wordsFromXml(xml) : null;
}

// ---- word times from the speech ----
// A word for comparing: small letters, no accents or punctuation ("Está," -> "esta").
const norm = (w) => String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9']/g, '');
// About how long saying a word takes (seconds). Only used as an upper limit: a word "lasts" until the next one
// starts, unless that is much later (a pause), so pauses show up as gaps between words.
const sayTime = (w) => Math.min(1.2, Math.max(0.22, 0.065 * norm(w).length + 0.12));
// Sounds and notes that are not speech: [Music], (Laughter), ♪, >> speaker marks, a leading "- ".
const clean = (txt) => String(txt).replace(/\[[^\]]*\]|\([^)]*\)|♪|>>+/g, ' ').replace(/^\s*-\s+/, '').replace(/\s+/g, ' ').trim();

// Automatic captions -> the spoken words in order: [{t, w, n}] (one start time per word).
function spokenWords(pieces) {
  const out = [];
  pieces.forEach((p) => clean(p.w).split(' ').forEach((w, i, all) => {
    const n = norm(w);
    if (n) out.push({ t: p.t + ((p.d || 0) * i) / all.length, w, n });
  }));
  return out.sort((a, b) => a.t - b.t);
}
// People-made caption lines -> words with a first guess of their time: each line's time shared by word length.
function lineWords(pieces) {
  const out = [];
  pieces.forEach((p, k) => {
    const ws = clean(p.w).split(' ').filter(Boolean);
    if (!ws.length) return;
    const next = pieces[k + 1];
    const end = Math.min(p.t + (p.d || 2), next && next.t > p.t ? next.t : Infinity);
    const weight = ws.map((w) => norm(w).length + 1), sum = weight.reduce((a, b) => a + b, 0);
    let at = 0;
    ws.forEach((w, i) => { out.push({ t: p.t + ((end - p.t) * at) / sum, w, n: norm(w) }); at += weight[i]; });
  });
  return out;
}
// Give each people-made word the time of the same word in the speech. Words are matched in order, near their
// guessed time; short common words ("the", "a", "de") must also have the next word match, so they do not latch
// onto the wrong place. Words with no match get a time between the matched words around them.
function timeWords(H, A) {
  const at = new Array(H.length).fill(null);
  // shift = how far the speech is from the guessed times, learned from the last match. Until the first match
  // anything within 8 s is accepted; after that only words near where they are expected (± 2.5 s), so a word the
  // automatic captions missed does not latch onto the same word said a little later.
  let j = 0, last = -Infinity, shift = 0, found = false;
  H.forEach((h, i) => {
    if (!h.n) return;
    const want = h.t + shift, win = found ? 2.5 : 8;
    while (j < A.length && A[j].t < want - win) j++;
    for (let k = j; k < Math.min(A.length, j + 30); k++) {
      const a = A[k];
      if (a.t > want + win) break;
      if (a.n !== h.n || a.t <= last) continue;
      if (h.n.length <= 3 && H[i + 1] && A[k + 1] && H[i + 1].n && H[i + 1].n !== A[k + 1].n) continue;
      at[i] = a.t; last = a.t; j = k + 1; shift = a.t - h.t; found = true; break;
    }
  });
  const anchors = at.map((t, i) => (t === null ? -1 : i)).filter((i) => i >= 0);
  if (!anchors.length) return [];
  return H.map((h, i) => {
    if (at[i] !== null) return { t: round(at[i]), w: h.w, from: true };
    // the matched words just before and after this one
    let lo = -1, hi = -1;
    for (const a of anchors) { if (a < i) lo = a; else { hi = a; break; } }
    // Keep the word's distance from the nearest matched word of its own sentence (spreading it evenly
    // between two matches would put it in the middle of a pause). A sentence's first word goes with the words after it.
    const opens = i === 0 || /[.?!]["'”’)]*$/.test(H[i - 1].w);
    const useHi = hi >= 0 && (lo < 0 || opens || hi - i < i - lo);
    // distance = about how long the words in between take to say
    const a = useHi ? hi : lo;
    let t = at[a] + (h.t - H[a].t);
    if (lo >= 0) t = Math.max(t, at[lo] + 0.05);
    if (hi >= 0) t = Math.min(t, at[hi] - 0.05);
    return { t: round(Math.max(0, t)), w: h.w, from: false };
  });
}
// Words with times -> pieces [{t, d, w}]: a word lasts until the next one, or about as long as saying it takes.
function withLengths(ws) {
  return ws.map((x, i) => {
    const next = ws[i + 1];
    const gap = next ? next.t - x.t : Infinity;
    return { t: x.t, d: round(Math.max(0.05, Math.min(gap, sayTime(x.w)))), w: x.w };
  });
}
export const __test = { timeWords, lineWords, spokenWords, withLengths, norm };

// json3: events with segs. Automatic captions give one seg per word with its own time (tOffsetMs);
// people-made captions give one seg per line. Either way, return small pieces with start times.
function wordsFromJson3(data) {
  const out = [];
  (data.events || []).forEach((ev) => {
    if (!ev.segs || ev.tStartMs === undefined) return;
    const start = ev.tStartMs / 1000, dur = (ev.dDurationMs || 0) / 1000;
    const segs = ev.segs.filter((s) => s.utf8 && s.utf8 !== '\n');
    segs.forEach((s, i) => {
      const w = s.utf8.replace(/\s+/g, ' ').trim();
      if (!w) return;
      const t = start + (s.tOffsetMs || 0) / 1000;
      const next = segs[i + 1];
      const end = next && next.tOffsetMs !== undefined ? start + next.tOffsetMs / 1000 : start + dur;
      out.push({ t: round(t), d: round(Math.max(0.05, end - t)), w: decode(w) });
    });
  });
  return out;
}
// srv3: <p t="ms" d="ms">text or <s t="offset ms">word</s>…</p>; the older format: <text start="s" dur="s">text</text>
function wordsFromXml(xml) {
  const out = [];
  const ps = [...xml.matchAll(/<p\b[^>]*\bt="(\d+)"[^>]*?(?:\bd="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g)];
  ps.forEach(([, t, d, body]) => {
    const start = +t / 1000, dur = (+d || 0) / 1000;
    const segs = [...body.matchAll(/<s\b[^>]*?(?:\bt="(\d+)")?[^>]*>([\s\S]*?)<\/s>/g)];
    if (!segs.length) {
      const w = decode(body.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      if (w) out.push({ t: round(start), d: round(Math.max(0.05, dur)), w });
      return;
    }
    segs.forEach(([, off, txt], i) => {
      const w = decode(txt.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      if (!w) return;
      const s = start + (+off || 0) / 1000;
      const nx = segs[i + 1] && segs[i + 1][1] !== undefined ? start + +segs[i + 1][1] / 1000 : start + dur;
      out.push({ t: round(s), d: round(Math.max(0.05, nx - s)), w });
    });
  });
  if (!out.length) {
    [...xml.matchAll(/<text\b[^>]*\bstart="([\d.]+)"[^>]*?(?:\bdur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g)].forEach(([, st, du, txt]) => {
      const w = decode(decode(txt)).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (w) out.push({ t: round(+st), d: round(Math.max(0.05, +du || 2)), w });
    });
  }
  return out;
}
const round = (x) => Math.round(x * 100) / 100;
function decode(s) {
  return s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

/* Dictation Practice — Sharaf Language Lab (English or Spanish: window.PEWE_L, set by ../site.js)
 * Guests: data is stored in this browser (localStorage).
 * Signed-in students: data is also saved to their account (see ../account.js),
 * so it follows them to any device and the teacher can see their scores.
 */
(() => {
  'use strict';

  const TRIES_PER_NEW_WORD = 10;
  const POINTS_PER_CORRECT = 10;
  const L = window.PEWE_L || { code: 'en', name: 'English', bcp: 'en-US', voiceRe: /^en[-_]US/i, anyVoiceRe: /^en\b/i };
  const ES = L.code === 'es';
  const STORE_KEY = window.PEWE_KEY ? window.PEWE_KEY('dictation-practice-v1') : 'dictation-practice-v1'; // guest data (Spanish: its own key)
  let storeKey = STORE_KEY;                         // becomes STORE_KEY + ':' + uid when signed in
  let cloudOK = false;                              // true once the account's data loaded

  // ---------- storage ----------
  function load(key = storeKey) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw);
        return { words: d.words || [], days: d.days || {} };
      }
    } catch (e) { /* ignore */ }
    return { words: [], days: {} };
  }
  let cloudTimer = null;
  function save() {
    try { localStorage.setItem(storeKey, JSON.stringify(db)); } catch (e) { /* ignore */ }
    if (window.PEWE && window.PEWE.user && cloudOK) {
      clearTimeout(cloudTimer);
      cloudTimer = setTimeout(flushCloud, 1500);
    }
  }
  function flushCloud() {
    clearTimeout(cloudTimer);
    cloudTimer = null;
    if (window.PEWE && window.PEWE.user && cloudOK) window.PEWE.save(db).catch((e) => console.warn('Cloud save failed', e));
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && cloudTimer) flushCloud(); });

  // Combine two copies of the data without counting anything twice:
  // words are matched by spelling (the copy with more tries wins), day totals take the larger value.
  function merge(a, b) {
    const out = { words: (a.words || []).map((w) => ({ ...w })), days: JSON.parse(JSON.stringify(a.days || {})) };
    (b.words || []).forEach((w) => {
      const i = out.words.findIndex((x) => norm(x.text) === norm(w.text));
      if (i < 0) out.words.push({ ...w });
      else if ((w.tries || 0) > (out.words[i].tries || 0)) out.words[i] = { ...w, id: out.words[i].id };
    });
    Object.entries(b.days || {}).forEach(([k, v]) => {
      const d = out.days[k] || (out.days[k] = {});
      ['tries', 'correct', 'score', 'newWords'].forEach((f) => { d[f] = Math.max(d[f] || 0, v[f] || 0); });
    });
    return out;
  }

  let db = load();

  // Sign in / sign out (event from ../account.js)
  document.addEventListener('pewe-auth', async (e) => {
    const user = e.detail.user;
    clearTimeout(cloudTimer);
    cloudOK = false;
    if (user) {
      storeKey = STORE_KEY + ':' + user.uid;
      let cloud = null;
      try { cloud = await window.PEWE.load(); cloudOK = true; } catch (err) { console.warn('Could not load account data', err); }
      // account data + this device's copy of it + anything practised as a guest on this device
      db = merge(merge(cloud || { words: [], days: {} }, load(storeKey)), load(STORE_KEY));
      try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ }
      save();
      if (cloudOK) flushCloud();
    } else {
      storeKey = STORE_KEY;
      db = load(storeKey);
    }
    refreshViews();
  });

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const norm = (s) => s.replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase();
  const plain = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // without accent marks
  // "✗" message: says so when only the accent marks are wrong (Spanish)
  const wrongMsg = (typed, text, lead) => (plain(typed) === plain(text) ? `✗ Almost! Check the accent marks: it is "${text}"` : `✗ ${lead} "${text}"`);
  const pct = (c, t) => (t ? Math.round((c / t) * 100) : 0);
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function day() {
    const k = todayKey();
    if (!db.days[k]) db.days[k] = { tries: 0, correct: 0, score: 0, newWords: 0 };
    return db.days[k];
  }
  function record(word, ok) {
    const d = day();
    d.tries++;
    if (ok) { d.correct++; d.score += POINTS_PER_CORRECT; }
    if (word) {
      word.tries = (word.tries || 0) + 1;
      if (ok) word.correct = (word.correct || 0) + 1;
      word.last = Date.now();
    }
    save();
    updateChip();
  }
  function updateChip() { $('chipScore').textContent = (db.days[todayKey()] || {}).score || 0; }

  // ---------- speech ----------
  const canSpeak = 'speechSynthesis' in window;
  function speak(text) {
    if (!canSpeak || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = L.bcp;
    u.rate = 0.8;
    const all = window.speechSynthesis.getVoices();
    const NOVELTY = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;
    const real = all.filter((x) => !NOVELTY.test(x.name));
    const v = real.find((x) => L.voiceRe.test(x.lang || '')) || real.find((x) => L.anyVoiceRe.test(x.lang || '')) || all.find((x) => L.anyVoiceRe.test(x.lang || ''));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  }
  if (!canSpeak) {
    ['learnSpeak', 'reviewSpeak'].forEach((id) => $(id).classList.add('hidden'));
  }

  // ---------- Spanish letters for an English keyboard ----------
  // Buttons under each answer box type á é í ó ú ü ñ ¿ ¡ where the cursor is.
  if (ES) {
    ['newWord', 'learnInput', 'reviewInput'].forEach((id) => {
      const inp = $(id);
      const bar = document.createElement('div');
      bar.className = 'accent-keys';
      bar.setAttribute('aria-label', 'Spanish letters');
      bar.innerHTML = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'].map((c) => `<button type="button" tabindex="-1" data-ch="${c}">${c}</button>`).join('');
      bar.addEventListener('mousedown', (e) => e.preventDefault()); // keep the cursor in the box
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ch]');
        if (!b || inp.disabled) return;
        const a = inp.selectionStart ?? inp.value.length, z = inp.selectionEnd ?? a;
        inp.value = inp.value.slice(0, a) + b.dataset.ch + inp.value.slice(z);
        inp.setSelectionRange(a + 1, a + 1);
        inp.focus();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
      inp.insertAdjacentElement('afterend', bar);
    });
  }

  // ---------- live colouring while typing ----------
  function liveColour(input, target) {
    input.classList.remove('right', 'wrong', 'ok', 'no');
    const v = norm(input.value);
    if (!v) return;
    input.classList.add(norm(target).startsWith(v) ? 'ok' : 'no');
  }

  // Check automatically once the learner has typed as many letters as the word has
  // (Enter still works to check early).
  function reachedEnd(input, target) {
    const v = input.value.replace(/[‘’]/g, "'").replace(/^\s+/, '').replace(/\s+/g, ' ').toLowerCase();
    return v.length >= norm(target).length;
  }

  // ---------- tabs ----------
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
    if (name === 'library') renderLibrary();
    if (name === 'today') renderToday();
    if (name === 'review') $('reviewEmpty').classList.toggle('hidden', db.words.length > 0);
  }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.goto)));

  function show(...ids) { ids.forEach((id) => $(id).classList.remove('hidden')); }
  function hide(...ids) { ids.forEach((id) => $(id).classList.add('hidden')); }

  // =====================================================
  // SPELL CHECK for new words (English word list in words.txt,
  // ordered from most to least common word)
  // =====================================================
  const dict = { list: null, set: null, rank: null, loading: null };

  function loadDict() {
    if (dict.loading) return dict.loading;
    dict.loading = fetch(ES ? 'words-es.txt' : 'words.txt') // no Spanish list yet: the check is skipped
      .then((r) => { if (!r.ok) throw new Error('no list'); return r.text(); })
      .then((txt) => {
        dict.list = txt.split(/\r?\n/).filter(Boolean);
        dict.set = new Set(dict.list);
        return true;
      })
      .catch(() => { dict.loading = null; return false; });
    return dict.loading;
  }

  // Optimal string alignment distance (typos: insert, delete, change, swap), stops early above max.
  function distance(a, b, max) {
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let prev2 = null, prev = new Array(lb + 1), cur;
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      cur = new Array(lb + 1); cur[0] = i;
      let rowMin = cur[0];
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v; if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[lb];
  }

  function suggest(word, n = 5) {
    const max = word.length <= 4 ? 1 : word.length >= 9 ? 3 : 2;
    const found = [];
    const list = dict.list;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (Math.abs(w.length - word.length) > max) continue;
      const d = distance(word, w, max);
      if (d <= max) found.push({ w, d, i });
    }
    // Closest spelling first; among equals, the more common word first.
    found.sort((x, y) => x.d - y.d || x.i - y.i);
    return found.slice(0, n).map((x) => x.w);
  }

  // Returns the words in the text that are not in the dictionary.
  function unknownWords(text) {
    return text.split(/[\s\-–—]+/)
      .map((t) => t.replace(/[‘’]/g, "'").replace(/^[^\p{L}']+|[^\p{L}']+$/gu, ''))
      .filter((t) => t && /^[\p{L}']+$/u.test(t))
      .filter((t) => !dict.set.has(t.toLowerCase()) && !dict.set.has(t.toLowerCase().replace(/'s$/, '')));
  }

  function matchCase(original, sug) {
    if (original === original.toUpperCase() && original.length > 1) return sug.toUpperCase();
    if (original[0] === original[0].toUpperCase()) return sug[0].toUpperCase() + sug.slice(1);
    return sug;
  }

  let acceptedSpelling = ''; // text the trainer chose to keep even though it looks wrong

  function showSpellBox(text, bad) {
    const box = $('spellBox');
    const word = bad[0];
    const sugs = suggest(word.toLowerCase()).map((s) => matchCase(word, s));
    box.innerHTML = `
      <p>⚠ <b>"${esc(word)}"</b> doesn't look like a correct ${L.name} spelling.</p>
      ${sugs.length ? `<p class="muted">Did you mean:</p><div class="sugs">${sugs.map((s) => `<button type="button" class="btn ghost small sug" data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>`
                    : '<p class="muted">No suggestions found.</p>'}
      <div class="row" style="margin-top:0">
        <button type="button" class="btn ghost small" id="spellKeep">Use "${esc(text)}" anyway</button>
        <button type="button" class="btn ghost small" id="spellEdit">Edit it myself</button>
      </div>`;
    show('spellBox');
    box.querySelectorAll('.sug').forEach((b) => b.addEventListener('click', () => {
      const re = new RegExp(`(^|[^\\p{L}'])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}'])`, 'u');
      $('newWord').value = $('newWord').value.replace(re, (m, pre) => pre + b.dataset.sug);
      hide('spellBox');
      $('learnForm').requestSubmit(); // re-check (phrases may have more than one problem), then start
    }));
    $('spellKeep').addEventListener('click', () => {
      acceptedSpelling = text;
      hide('spellBox');
      $('learnForm').requestSubmit();
    });
    $('spellEdit').addEventListener('click', () => { hide('spellBox'); $('newWord').focus(); $('newWord').select(); });
  }

  $('newWord').addEventListener('focus', loadDict, { once: true });
  $('newWord').addEventListener('input', () => hide('spellBox'));

  // =====================================================
  // NEW WORD: practise 10 times, then add to the library
  // =====================================================
  const learn = { text: '', note: '', hide: false, results: [], waiting: false };

  $('learnForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('newWord').value.trim().replace(/\s+/g, ' ');
    if (!text) return;
    if (text !== acceptedSpelling) {
      $('learnStart').disabled = true;
      $('learnStart').textContent = 'Checking spelling…';
      const ok = await loadDict();
      $('learnStart').disabled = false;
      $('learnStart').textContent = 'Start practice';
      if (ok) { // if the word list cannot load (offline), skip the check
        const bad = unknownWords(text);
        if (bad.length) { showSpellBox(text, bad); return; }
      }
    }
    acceptedSpelling = '';
    hide('spellBox');
    learn.text = text;
    learn.note = $('newNote').value.trim();
    learn.hide = $('learnHide').checked;
    learn.results = [];
    learn.waiting = false;
    hide('learnSetup', 'learnDone');
    show('learnRun');
    $('learnTarget').textContent = learn.hide ? '•'.repeat(Math.min(text.length, 14)) : text;
    $('learnTarget').classList.toggle('masked', learn.hide);
    $('learnNote').textContent = learn.note;
    renderLearnStep();
    speak(text);
  });

  function renderLearnStep() {
    const n = learn.results.length;
    $('learnCounter').textContent = `Try ${Math.min(n + 1, TRIES_PER_NEW_WORD)} of ${TRIES_PER_NEW_WORD}`;
    const dots = [];
    for (let i = 0; i < TRIES_PER_NEW_WORD; i++) {
      const r = learn.results[i];
      dots.push(`<span class="dot ${r === true ? 'right' : r === false ? 'wrong' : i === n ? 'current' : ''}"></span>`);
    }
    $('learnDots').innerHTML = dots.join('');
    const inp = $('learnInput');
    inp.value = '';
    inp.className = 'answer';
    inp.disabled = false;
    $('learnFeedback').textContent = '';
    $('learnFeedback').className = 'feedback';
    $('learnCheck').textContent = 'Check';
    inp.focus();
  }

  function learnCheck() {
    const inp = $('learnInput');
    if (learn.waiting) { // move to next try
      learn.waiting = false;
      if (learn.results.length >= TRIES_PER_NEW_WORD) return finishLearn();
      return renderLearnStep();
    }
    if (!inp.value.trim()) return;
    const ok = norm(inp.value) === norm(learn.text);
    learn.results.push(ok);
    record(null, ok);
    inp.classList.remove('ok', 'no');
    inp.classList.add(ok ? 'right' : 'wrong');
    inp.disabled = true;
    const fb = $('learnFeedback');
    fb.className = 'feedback ' + (ok ? 'right' : 'wrong');
    fb.textContent = ok ? '✓ Correct!' : wrongMsg(inp.value, learn.text, 'Not quite — it is');
    learn.waiting = true;
    $('learnCheck').textContent = learn.results.length >= TRIES_PER_NEW_WORD ? 'Finish' : 'Next';
    // update dots
    renderDotsOnly();
    $('learnCheck').focus();
    if (ok) setTimeout(() => { if (learn.waiting && learn.results.length < TRIES_PER_NEW_WORD) learnCheck(); }, 700);
  }
  function renderDotsOnly() {
    const dots = [];
    for (let i = 0; i < TRIES_PER_NEW_WORD; i++) {
      const r = learn.results[i];
      dots.push(`<span class="dot ${r === true ? 'right' : r === false ? 'wrong' : ''}"></span>`);
    }
    $('learnDots').innerHTML = dots.join('');
  }

  function finishLearn() {
    const correct = learn.results.filter(Boolean).length;
    const existing = db.words.find((w) => norm(w.text) === norm(learn.text));
    let word = existing;
    if (!word) {
      word = { id: uid(), text: learn.text, note: learn.note, added: todayKey(), tries: 0, correct: 0 };
      db.words.push(word);
      day().newWords++;
    } else if (learn.note) {
      word.note = learn.note;
    }
    word.tries += TRIES_PER_NEW_WORD;
    word.correct += correct;
    word.last = Date.now();
    save();
    hide('learnRun');
    show('learnDone');
    $('learnSummary').innerHTML = `
      <div class="big-num">${correct}/${TRIES_PER_NEW_WORD}</div>
      <div class="line"><b>${esc(learn.text)}</b> — ${pct(correct, TRIES_PER_NEW_WORD)}% correct</div>
      <div class="line muted">${existing ? 'This word was already in the library; its stats were updated.' : 'Saved to the library.'}</div>`;
    $('newWord').value = '';
    $('newNote').value = '';
  }

  $('learnCheck').addEventListener('click', learnCheck);
  $('learnInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); learnCheck(); } });
  $('learnCheck').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); learnCheck(); } });
  $('learnInput').addEventListener('input', () => {
    liveColour($('learnInput'), learn.text);
    if (reachedEnd($('learnInput'), learn.text)) learnCheck();
  });
  $('learnSpeak').addEventListener('click', () => speak(learn.text));
  $('learnQuit').addEventListener('click', () => {
    if (!confirm('Cancel this word? It will not be added to the library.')) return;
    hide('learnRun'); show('learnSetup');
  });
  $('learnAgain').addEventListener('click', () => { hide('learnDone'); show('learnSetup'); $('newWord').focus(); });

  // =====================================================
  // REVIEW: practise previous words, then show accuracy
  // =====================================================
  const review = { queue: [], i: 0, correct: 0, missed: [], showWord: false, waiting: false, hinted: false };

  function pickWords(count) {
    // Weaker and less-practised words get a better chance to appear.
    const scored = db.words.map((w) => {
      const acc = w.tries ? w.correct / w.tries : 0;
      const weight = (1 - acc) + 1 / (1 + (w.tries || 0)) + Math.random();
      return { w, weight };
    });
    scored.sort((a, b) => b.weight - a.weight);
    const n = count === 'all' ? scored.length : Math.min(Number(count), scored.length);
    const chosen = scored.slice(0, n).map((x) => x.w);
    for (let i = chosen.length - 1; i > 0; i--) { // shuffle
      const j = Math.floor(Math.random() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    return chosen;
  }

  $('reviewForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!db.words.length) { show('reviewEmpty'); return; }
    review.queue = pickWords($('reviewCount').value);
    review.i = 0; review.correct = 0; review.missed = [];
    review.showWord = $('reviewShow').checked;
    hide('reviewSetup', 'reviewDone');
    show('reviewRun');
    renderReviewStep();
  });

  function current() { return review.queue[review.i]; }

  function renderReviewStep() {
    const w = current();
    review.waiting = false;
    review.hinted = false;
    $('reviewCounter').textContent = `Word ${review.i + 1} of ${review.queue.length}`;
    $('reviewBar').style.width = pct(review.i, review.queue.length) + '%';
    const t = $('reviewTarget');
    t.textContent = review.showWord ? w.text : '•'.repeat(Math.min(w.text.length, 14));
    t.classList.toggle('masked', !review.showWord);
    $('reviewNote').textContent = w.note || '';
    const inp = $('reviewInput');
    inp.value = ''; inp.className = 'answer'; inp.disabled = false;
    $('reviewFeedback').textContent = ''; $('reviewFeedback').className = 'feedback';
    $('reviewCheck').textContent = 'Check';
    $('reviewHint').disabled = review.showWord;
    inp.focus();
    speak(w.text);
  }

  function reviewCheck() {
    if (review.waiting) {
      review.i++;
      if (review.i >= review.queue.length) return finishReview();
      return renderReviewStep();
    }
    const inp = $('reviewInput');
    if (!inp.value.trim()) return;
    const w = current();
    const ok = norm(inp.value) === norm(w.text);
    record(w, ok);
    if (ok) review.correct++; else review.missed.push(w.text);
    inp.classList.remove('ok', 'no');
    inp.classList.add(ok ? 'right' : 'wrong');
    inp.disabled = true;
    const fb = $('reviewFeedback');
    fb.className = 'feedback ' + (ok ? 'right' : 'wrong');
    fb.textContent = ok ? '✓ Correct!' : wrongMsg(inp.value, w.text, 'The answer is');
    if (!ok) { $('reviewTarget').textContent = w.text; $('reviewTarget').classList.remove('masked'); }
    review.waiting = true;
    $('reviewCheck').textContent = review.i + 1 >= review.queue.length ? 'Finish' : 'Next';
    $('reviewCheck').focus();
    // Correct answers move on by themselves; wrong ones wait so the learner can see the right spelling.
    if (ok) {
      const at = review.i;
      setTimeout(() => { if (review.waiting && review.i === at && review.i + 1 < review.queue.length) reviewCheck(); }, 900);
    }
  }

  function finishReview() {
    const total = review.queue.length;
    const d = db.days[todayKey()] || { tries: 0, correct: 0, score: 0 };
    hide('reviewRun');
    show('reviewDone');
    $('reviewSummary').innerHTML = `
      <div class="big-num">${pct(review.correct, total)}%</div>
      <div class="line">Accuracy this round: <b>${review.correct}</b> of <b>${total}</b> correct (+${review.correct * POINTS_PER_CORRECT} pts)</div>
      <div class="line">Today's total score: <b>${d.score}</b> pts · today's accuracy ${pct(d.correct, d.tries)}%</div>
      ${review.missed.length ? `<div class="missed"><div class="muted">Practise these again:</div>${review.missed.map((m) => `<span>${esc(m)}</span>`).join('')}</div>` : '<div class="line">Perfect round! 🎉</div>'}`;
  }

  $('reviewCheck').addEventListener('click', reviewCheck);
  $('reviewInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reviewCheck(); } });
  $('reviewCheck').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reviewCheck(); } });
  $('reviewInput').addEventListener('input', () => {
    if (review.showWord || review.hinted) liveColour($('reviewInput'), current().text);
    if (!review.waiting && reachedEnd($('reviewInput'), current().text)) reviewCheck();
  });
  $('reviewSpeak').addEventListener('click', () => current() && speak(current().text));
  $('reviewHint').addEventListener('click', () => {
    const w = current(); if (!w || review.waiting) return;
    review.hinted = true;
    const t = $('reviewTarget');
    t.textContent = w.text[0] + ' ' + '_ '.repeat(w.text.length - 1).trim();
    t.classList.remove('masked');
    $('reviewInput').focus();
  });
  $('reviewQuit').addEventListener('click', () => {
    if (review.i === 0 && !review.waiting) { hide('reviewRun'); show('reviewSetup'); return; }
    review.queue = review.queue.slice(0, review.i + (review.waiting ? 1 : 0));
    finishReview();
  });
  $('reviewAgain').addEventListener('click', () => { hide('reviewDone'); show('reviewSetup'); });

  // =====================================================
  // LIBRARY
  // =====================================================
  function renderLibrary() {
    const q = norm($('libSearch').value || '');
    const list = db.words
      .filter((w) => !q || norm(w.text).includes(q) || norm(w.note || '').includes(q))
      .sort((a, b) => a.text.localeCompare(b.text));
    $('libCount').textContent = `(${db.words.length})`;
    $('libEmpty').classList.toggle('hidden', db.words.length > 0);
    $('libTable').classList.toggle('hidden', db.words.length === 0);
    $('libTable').querySelector('tbody').innerHTML = list.map((w) => {
      const a = pct(w.correct, w.tries);
      return `<tr>
        <td><div class="w">${esc(w.text)}</div>${w.note ? `<div class="n">${esc(w.note)}</div>` : ''}</td>
        <td class="${a >= 80 ? 'acc-good' : 'acc-bad'}">${w.tries ? a + '%' : '–'}</td>
        <td>${w.tries || 0}</td>
        <td>${esc(w.added || '')}</td>
        <td><button class="del" data-id="${w.id}" title="Delete">✕</button></td>
      </tr>`;
    }).join('');
  }
  $('libSearch').addEventListener('input', renderLibrary);
  $('libTable').addEventListener('click', (e) => {
    const b = e.target.closest('.del'); if (!b) return;
    const w = db.words.find((x) => x.id === b.dataset.id);
    if (!w || !confirm(`Delete "${w.text}" from the library?`)) return;
    db.words = db.words.filter((x) => x.id !== w.id);
    save(); renderLibrary();
  });

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dictation-backup-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.words)) throw new Error('bad file');
      let added = 0;
      data.words.forEach((w) => {
        if (!w || typeof w.text !== 'string') return;
        if (db.words.some((x) => norm(x.text) === norm(w.text))) return;
        db.words.push({ id: uid(), text: w.text, note: w.note || '', added: w.added || todayKey(), tries: w.tries || 0, correct: w.correct || 0 });
        added++;
      });
      Object.entries(data.days || {}).forEach(([k, v]) => { if (!db.days[k]) db.days[k] = v; });
      save(); renderLibrary(); updateChip();
      alert(`Imported ${added} new word(s).`);
    } catch (err) {
      alert('That file could not be read. Please choose a backup made with Export.');
    }
    e.target.value = '';
  });

  // =====================================================
  // TODAY
  // =====================================================
  function renderToday() {
    const d = db.days[todayKey()] || { tries: 0, correct: 0, score: 0, newWords: 0 };
    $('tScore').textContent = d.score;
    $('tAcc').textContent = d.tries ? pct(d.correct, d.tries) + '%' : '–';
    $('tTries').textContent = d.tries;
    $('tNew').textContent = d.newWords || 0;

    const rows = [];
    const max = Math.max(1, ...Object.values(db.days).map((x) => x.score || 0));
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(); dt.setDate(dt.getDate() - i);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const x = db.days[k] || { score: 0, tries: 0, correct: 0 };
      const label = dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      rows.push(`<div class="hrow"><span>${label}</span><div class="hbar"><div style="width:${(x.score / max) * 100}%"></div></div><span class="hval">${x.score} pts</span></div>`);
    }
    $('history').innerHTML = rows.join('');
  }

  // Redraw whatever is on screen after the data changed (sign in / sign out).
  function refreshViews() {
    updateChip();
    const active = document.querySelector('.tab.active');
    if (active) showTab(active.dataset.tab);
    const hint = $('acctHint');
    if (hint) hint.classList.toggle('hidden', !(window.PEWE && window.PEWE.enabled && !window.PEWE.user));
  }
  const hintBtn = $('acctHintBtn');
  if (hintBtn) hintBtn.addEventListener('click', () => window.PEWE && window.PEWE.openSignIn && window.PEWE.openSignIn());

  // init
  if (canSpeak) window.speechSynthesis.getVoices();
  updateChip();
})();

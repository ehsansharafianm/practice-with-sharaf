// Shared top bar for every page: logo, page tabs, the language switch and the light/dark slider.
// Light theme is the default; the choice is remembered on this device.
// To add a new practice tool, add it to PAGES below.
(function () {
  var PAGES = [
    { name: 'Home', path: '' },
    { name: 'Vocabulary', path: 'vocabulary/' }, // words with meanings and pronunciation, and the learner's own library
    { name: 'Pronunciation', path: 'pronunciation/' },
    { name: 'Shadowing', path: 'shadowing/' },
    { name: 'Dictation', path: 'dictation/' }
  ];

  var KEY = 'pewe-theme';
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
  root.setAttribute('data-theme', saved === 'dark' ? 'dark' : 'light');

  // ---- the language being practised: English or Spanish (Spain) ----
  // Every tool reads window.PEWE_L when it starts. Choosing another language reloads the page.
  // A link can also choose it: ?lang=es or ?lang=en.
  var LANG_KEY = 'pewe-lang';
  var LANGS = {
    en: { code: 'en', name: 'English', native: 'English', flag: '🇬🇧', bcp: 'en-US', region: 'US', accent: 'American',
          voiceRe: /^en[-_]US/i, anyVoiceRe: /^en\b/i },
    es: { code: 'es', name: 'Spanish', native: 'Español', flag: '🇪🇸', bcp: 'es-ES', region: 'Spain', accent: 'Spanish',
          voiceRe: /^es[-_]ES/i, anyVoiceRe: /^es\b/i }
  };
  var lang = 'en';
  var chosen = false;
  try { chosen = !!localStorage.getItem(LANG_KEY); lang = localStorage.getItem(LANG_KEY) || 'en'; } catch (e) { /* ignore */ }
  var asked = (location.search.match(/[?&]lang=(en|es)\b/) || [])[1];
  if (asked) { chosen = true; lang = asked; try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ } }
  // The home page shows the big language choice only to visitors who have not picked one yet.
  if (chosen) root.setAttribute('data-lang-chosen', '');
  if (!LANGS[lang]) lang = 'en';
  window.PEWE_LANG = lang;
  window.PEWE_L = LANGS[lang];
  root.setAttribute('data-lang', lang);
  // Storage keys: English keeps the old keys, Spanish adds "-es", so the two never mix.
  window.PEWE_KEY = function (k) { return lang === 'en' ? k : k + '-' + lang; };

  // Site root = folder that holds this script.
  var base = (document.currentScript && document.currentScript.src || '').replace(/site\.js(\?.*)?$/, '');

  // Fill in language words on the page: <span class="L-name">, <span class="L-accent">, the title badge (.L-badge),
  // and Spanish examples in inputs that have data-ph-es="…".
  function fillLang() {
    var L = window.PEWE_L;
    document.querySelectorAll('.L-name').forEach(function (el) { el.textContent = L.name; });
    document.querySelectorAll('.L-accent').forEach(function (el) { el.textContent = L.accent; });
    document.querySelectorAll('.L-badge').forEach(function (el) { el.textContent = L.flag + ' ' + L.name; el.title = 'You are practising ' + L.name + '. Change it at the top right.'; });
    if (lang === 'es') document.querySelectorAll('[data-ph-es]').forEach(function (el) { el.placeholder = el.getAttribute('data-ph-es').replace(/\\n/g, '\n'); });
  }

  // Any button with data-set-lang="en|es" (like the big choice on the home page) changes the language.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-set-lang]');
    if (!b) return;
    var code = b.getAttribute('data-set-lang');
    if (!LANGS[code]) return;
    try { localStorage.setItem(LANG_KEY, code); } catch (err) { /* ignore */ }
    root.setAttribute('data-lang-chosen', '');
    if (code !== lang) location.reload();
  });


  // ---------- Line icons instead of emoji ----------
  // Buttons and labels across the site are written with emoji (for example "🔁 Play, then repeat").
  // Each known emoji is shown as a line icon in the site's style. New text set by the pages is changed too.
  var ICONS = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/>',
    ear: '<path d="M7 9.5a5 5 0 1 1 10 0c0 3.2-3.5 4.2-3.5 7.2a3 3 0 0 1-5.6 1.4"/><path d="M10 10a2 2 0 1 1 3.2 1.6"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    slow: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l-3.5-4.5"/>',
    books: '<path d="M4 4.5h4v15H4zM10 4.5h4v15h-4zM16 5.6l3.6-1 3 13.8-3.6 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    next: '<path d="M18 5v14M6 5l9 7-9 7z"/>',
    prev: '<path d="M6 5v14M18 5l-9 7 9 7z"/>',
    speak: '<path d="M4 5h16v11H10l-4 3.5V16H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    speaker: '<path d="M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    cards: '<rect x="3" y="7" width="12" height="14" rx="2"/><path d="M8 3.5h10a2 2 0 0 1 2 2V17"/>',
    warn: '<path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.3v.2"/>',
    flag: '<path d="M5 21V3.5M5 4h12l-2.5 4L17 12H5"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    refresh: '<path d="M19.5 10A8 8 0 0 0 5 7.5M4.5 4v4h4M4.5 14A8 8 0 0 0 19 16.5M19.5 20v-4h-4"/>',
    question: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.7M12 16.8v.2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2.8h6v3H9zM9 11h6M9 15h4"/>',
    pen: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-2.4 3M6.6 7.6C4.4 9.1 3 12 3 12s4 6 9 6c1.5 0 2.8-.4 4-1"/>',
    eye: '<path d="M2.5 12S6.5 5.5 12 5.5 21.5 12 21.5 12 17.5 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    record: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
    hourglass: '<path d="M7 3h10M7 21h10M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9"/>',
    tv: '<rect x="3" y="6.5" width="18" height="12" rx="2"/><path d="M8 21.5h8M9 2.5l3 4 3-4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    woman: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0M8 7.5c0 5-1.5 6-3 6.5M16 7.5c0 5 1.5 6 3 6.5"/>',
    man: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>'
  };
  var EMOJI = {
    '🎙': 'mic', '🔁': 'repeat', '🎧': 'headphones', '👂': 'ear', '⭐': 'star', '🐢': 'slow', '📚': 'books', '➕': 'plus',
    '⏭': 'next', '⏮': 'prev', '🗣': 'speak', '🔊': 'speaker', '🃏': 'cards', '⚠': 'warn', '🎉': 'flag', '⏸': 'pause',
    '⏹': 'stop', '🔄': 'refresh', '❓': 'question', '🔗': 'link', '📋': 'clipboard', '✍': 'pen', '📄': 'file', '💡': 'bulb',
    '🙈': 'eyeoff', '👁': 'eye', '☀': 'sun', '🌙': 'moon', '🔒': 'lock', '⏺': 'record', '⏳': 'hourglass', '📺': 'tv',
    '🎯': 'target', '👩': 'woman', '👨': 'man'
  };
  function icon(name) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>'; }
  window.PEWE_ICON = icon;
  var EMOJI_RE = new RegExp('(' + Object.keys(EMOJI).join('|') + ')️?', 'g');
  var SKIP = 'textarea, script, style, select, option, title, input, [contenteditable], .no-ic';
  function swapText(node) {
    var t = node.nodeValue, p = node.parentNode;
    if (!p || !t || t.search(EMOJI_RE) < 0) return;
    if (p.nodeType !== 1 || (p.closest && p.closest(SKIP)) || p.namespaceURI === 'http://www.w3.org/2000/svg') return;
    var frag = document.createDocumentFragment(), last = 0, m;
    EMOJI_RE.lastIndex = 0;
    while ((m = EMOJI_RE.exec(t))) {
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      var holder = document.createElement('span');
      holder.innerHTML = icon(EMOJI[m[1]]);
      frag.appendChild(holder.firstChild);
      last = m.index + m[0].length;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    p.replaceChild(frag, node);
  }
  function swapAll(root) {
    if (!root) return;
    if (root.nodeType === 3) { swapText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), list = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.search(EMOJI_RE) >= 0) list.push(n);
    list.forEach(swapText);
  }
  document.addEventListener('DOMContentLoaded', function () {
    swapAll(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'characterData') swapText(m.target);
        else m.addedNodes.forEach(swapAll);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });


  // ---------- Listening for a word or a sentence (speech recognition), shared by the pages ----------
  // Works the same in Chrome, Edge and Safari (iPhone and iPad included; every iPhone browser uses Safari's engine):
  // - partial results are asked for, and the last thing heard is kept, because phones sometimes end
  //   without a "final" result;
  // - listening stops by itself a moment after the last word (quietMs), and after maxMs at most,
  //   because iPhones do not always stop on their own;
  // - if the browser never says it has stopped, the answer comes anyway 1.5 s after asking it to stop.
  // PEWE_HEAR({ alternatives, sentence, quietMs, maxMs }) -> { stop(), done: Promise<{ alts, text, error }> }
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.PEWE_IOS = IOS;
  // A short log of every microphone and voice step (shown on the check page, check/; also in the console).
  window.PEWE_LOG = function (m) {
    var L = window.__peweLog = window.__peweLog || [];
    L.push((performance.now() / 1000).toFixed(2) + 's  ' + m);
    if (L.length > 400) L.shift();
    try { document.dispatchEvent(new CustomEvent('pewe-log')); } catch (e) { /* ignore */ }
  };
  var LOG = window.PEWE_LOG;
  // iPhone and iPad (Safari 17 and later): tell the phone whether the page is recording or playing sound.
  // Left in "recording" after listening, the speaker can stay quiet and the next recording can stay empty;
  // "playing" also plays when the phone is on silent.
  function audioSession(type) {
    try {
      if (navigator.audioSession && navigator.audioSession.type !== type) { navigator.audioSession.type = type; LOG('audio session: ' + type); }
    } catch (e) { LOG('audio session error: ' + (e && e.message)); }
  }
  window.PEWE_AUDIO_SESSION = audioSession;
  // Only one listener at a time. When listening ends it is always fully let go (abort): an iPhone that is still
  // holding the microphone hears nothing the next time, and keeps the speaker quiet (no sound for "Listen").
  var listening = null;
  window.PEWE_MIC_FREE_AT = 0; // when the microphone was last let go (the voice waits a moment after it)
  window.PEWE_HEAR = function (o) {
    o = o || {};
    var SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
    var api = { stop: function () {} };
    api.done = new Promise(function (resolve) {
      if (!SRC) return resolve({ alts: [], text: '', error: 'unsupported' });
      try { if (window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      if (listening) { LOG('mic: letting go of an old listener'); try { listening.abort(); } catch (e) { /* ignore */ } listening = null; } // one that never let go
      var r = new SRC(), alts = [], text = '', error = '', finished = false, quiet = null, cap = null, backstop = null;
      r.lang = (window.PEWE_L && window.PEWE_L.bcp) || 'en-US';
      r.maxAlternatives = o.alternatives || 1; r.continuous = false; r.interimResults = true;
      function letGo() {
        r.onresult = r.onerror = r.onend = null;
        try { r.abort(); } catch (e) { /* ignore */ }
        if (listening === r) listening = null;
        window.PEWE_MIC_FREE_AT = Date.now();
        LOG('mic: let go');
        audioSession('playback');
      }
      function end() {
        if (finished) return;
        finished = true; clearTimeout(quiet); clearTimeout(cap); clearTimeout(backstop);
        LOG('mic: done, heard "' + text + '"' + (error ? ', error ' + error : ''));
        letGo();
        resolve({ alts: alts, text: text, error: text ? '' : error });
      }
      function stop() { if (finished) return; LOG('mic: stop'); try { r.stop(); } catch (e) { /* ignore */ } clearTimeout(backstop); backstop = setTimeout(function () { LOG('mic: no "end" from the browser, going on'); end(); }, 1000); }
      r.onresult = function (e) {
        var parts = [];
        for (var i = 0; i < e.results.length; i++) parts.push(e.results[i][0].transcript);
        var heard = parts.join(' ').replace(/\s+/g, ' ').trim();
        if (heard) {
          if (heard !== text) LOG('mic: heard "' + heard + '"' + (e.results[e.results.length - 1].isFinal ? ' (final)' : ''));
          text = heard;
          var first = e.results[0], list = [];
          for (var k = 0; k < first.length; k++) { var t = (first[k].transcript || '').trim(); if (t) list.push(t); }
          alts = e.results.length > 1 || !list.length ? [text] : list;
        }
        clearTimeout(quiet); quiet = setTimeout(stop, o.quietMs || (o.sentence ? 2000 : 1200));
      };
      r.onerror = function (e) { error = e.error || 'error'; LOG('mic: error ' + error); };
      r.onend = function () { LOG('mic: end'); end(); };
      if (r.addEventListener) ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'audioend', 'nomatch'].forEach(function (ev) { r.addEventListener(ev, function () { LOG('mic: ' + ev); }); });
      listening = r;
      audioSession('play-and-record');
      LOG('mic: start (' + r.lang + ')');
      try { r.start(); } catch (e) { error = 'busy'; LOG('mic: start failed ' + (e && e.message)); return end(); }
      cap = setTimeout(stop, o.maxMs || (o.sentence ? 20000 : 8000));
      api.stop = stop;
    });
    return api;
  };
  // A plain message for a speech recognition problem ('' when there is nothing special to say).
  window.PEWE_MIC_HELP = function (error) {
    var name = (window.PEWE_L && window.PEWE_L.name) || 'this language';
    if (!error || error === 'no-speech' || error === 'aborted' || error === 'busy') return '';
    if (error === 'unsupported') return IOS ? 'Saying words needs Safari on iPhone and iPad. Open the site in Safari, or type instead.' : 'Saying words works in Chrome, Edge and Safari. Please type instead.';
    if (error === 'not-allowed') return IOS ? 'The microphone is blocked for this site. Tap aA in the address bar → Website Settings → Microphone → Allow, then try again.' : 'The microphone is blocked for this site. Click the icon left of the address, allow the microphone, then try again.';
    if (error === 'service-not-allowed') return IOS ? 'Speech recognition is off on this iPhone. Turn on Dictation: Settings → General → Keyboard → Enable Dictation. Then try again.' : 'The browser did not allow speech recognition. Allow the microphone for this site (icon left of the address), then try again.';
    if (error === 'audio-capture') return 'No microphone could be used. Check that one is connected and that no other app (a call, a recording) is using it.';
    if (error === 'network') return 'Speech recognition needs the internet. Check your connection and try again.';
    if (error === 'language-not-supported') return 'This browser cannot recognise ' + name + ' speech. Try Chrome, Edge or Safari.';
    return 'The microphone did not work (' + error + '). Please try again.';
  };

  // ---------- Reading aloud on iPhone and iPad ----------
  // Every page reads words with the browser's voice (speechSynthesis): it stops what is playing, then speaks.
  // Safari on iPhone often drops a "speak" that comes right after a "stop", can get stuck paused, only lets
  // speech start after a tap, and stays silent with some voices. So, on iPhone and iPad only:
  // - "stop" only stops when something is playing, and a "speak" right after a stop waits a moment;
  // - the first tap on the page unlocks the voice (a silent, empty word), but never a tap that starts the
  //   microphone: on iPhone, a word playing while listening starts leaves the microphone empty;
  // - speech is resumed before speaking (in case it is stuck paused);
  // - if nothing has started after 2 seconds, the same text is tried once more with the iPhone's own voice.
  // The page's own code (onend, onboundary, …) works the same.
  (function () {
    if (!('speechSynthesis' in window)) return;
    var ss = window.speechSynthesis;
    var realSpeak = ss.speak.bind(ss), realCancel = ss.cancel.bind(ss);
    window.PEWE_SPEECH_RAW = { speak: realSpeak, cancel: realCancel }; // the browser's own, for the check page
    if (!IOS) return;
    var lastCancel = 0, keep = [], unlocked = false;
    ss.cancel = function () { if (ss.speaking || ss.pending) { lastCancel = Date.now(); realCancel(); } };
    function go(u) {
      try { ss.resume(); } catch (e) { /* ignore */ }
      audioSession('playback');
      if (u.addEventListener) ['start', 'end', 'error'].forEach(function (ev) { u.addEventListener(ev, function (x) { LOG('voice: ' + ev + (x && x.error ? ' ' + x.error : '') + ' "' + u.text + '"'); }); });
      LOG('voice: speak "' + u.text + '"' + (u.voice ? ' (' + u.voice.name + ')' : ''));
      realSpeak(u);
      if (u.__retry) return;
      var started = false;
      u.addEventListener('start', function () { started = true; });
      setTimeout(function () {
        if (started || ss.speaking || keep.indexOf(u) < 0) return;
        LOG('voice: nothing started after 2 s, trying the iPhone\'s own voice');
        var v = new SpeechSynthesisUtterance(u.text); // again, with the iPhone's own voice for this language
        v.lang = u.lang; v.rate = u.rate; v.pitch = u.pitch; v.volume = u.volume; v.__retry = true;
        ['onstart', 'onend', 'onerror', 'onboundary', 'onpause', 'onresume'].forEach(function (k) { if (u[k]) v[k] = u[k]; });
        keep.push(v);
        ss.cancel(); // only if something is playing; then wait a moment, like any speak after a stop
        setTimeout(function () { try { ss.resume(); } catch (e) { /* ignore */ } realSpeak(v); }, Math.max(0, 250 - (Date.now() - lastCancel)));
        soundTip(true);
      }, 2000);
    }
    ss.speak = function (u) {
      keep.push(u); if (keep.length > 30) keep.shift(); // keep them alive until they are spoken
      soundTip(false);
      var wait = Math.max(250 - (Date.now() - lastCancel), 400 - (Date.now() - (window.PEWE_MIC_FREE_AT || 0)));
      if (wait > 0) setTimeout(function () { go(u); }, wait); else go(u);
    };
    function unlock(e) {
      if (unlocked) return;
      var t = e && e.target;
      if (t && t.closest && t.closest('.mic-btn, #mSayBtn, [data-mic]')) return;
      unlocked = true;
      var u = new SpeechSynthesisUtterance(' '); u.volume = 0;
      try { realSpeak(u); } catch (e) { /* ignore */ }
    }
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('click', unlock, true);
  })();
  // "No sound?" tip, iPhone and iPad only: once, the first time something is read aloud (silent mode mutes the
  // browser's voice there), and again when the voice did not start.
  function soundTip(again) {
    var KEY = 'pewe-sound-tip';
    try { if (!again && localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
    var old = document.querySelector('.sound-tip'); if (old) old.remove();
    var tip = document.createElement('div');
    tip.className = 'sound-tip';
    tip.setAttribute('role', 'status');
    tip.innerHTML = '<span>No sound? Check that your iPhone is not on silent mode, and turn the volume up.</span><button type="button" aria-label="Close">✕</button>';
    tip.querySelector('button').onclick = function () { tip.remove(); };
    (document.body || document.documentElement).appendChild(tip);
    setTimeout(function () { if (tip.isConnected) tip.remove(); }, 9000);
  }

  // ---------- Page tabs (Vocabulary, Pronunciation, Shadowing, Dictation) for screen readers and the keyboard ----------
  // Each page switches tabs itself (the "active" class on .tab and on its #tab-<name> panel).
  // Here we only add the ARIA links, keep aria-selected and tabindex in step with "active",
  // and let Left/Right/Home/End move between tabs.
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.tabs[role="tablist"]').forEach(function (list) {
      var tabs = Array.prototype.slice.call(list.querySelectorAll('.tab[data-tab]'));
      if (!tabs.length) return;
      function sync() {
        var any = tabs.some(function (t) { return t.classList.contains('active'); });
        tabs.forEach(function (t, i) {
          var on = t.classList.contains('active') || (!any && i === 0);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
        });
      }
      tabs.forEach(function (t) {
        var name = t.dataset.tab, panel = document.getElementById('tab-' + name);
        if (!t.id) t.id = 'tabbtn-' + name;
        if (panel) {
          t.setAttribute('aria-controls', panel.id);
          panel.setAttribute('role', 'tabpanel');
          panel.setAttribute('aria-labelledby', t.id);
        }
        new MutationObserver(sync).observe(t, { attributes: true, attributeFilter: ['class'] });
      });
      list.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n === undefined) return;
        e.preventDefault();
        var next = tabs[(n + tabs.length) % tabs.length];
        next.focus();
        next.click();
      });
      sync();
    });
  });

  // ---------- Side art: the writing desk (quill, inkwell, open book, wax seal, letter) ----------
  // Faint line drawings in the empty space beside the page. Wide screens: down both sides, staying in place
  // while the page scrolls. Phones and tablets: behind the page title, and at the bottom of the page.
  var DESK = {
    quill: '<path d="M-4 44C8 10 26-24 34-46C14-34-6-6-12 26Z"/><path d="M-8 30C4 0 18-24 30-42"/><path d="M-2 14L10 16M2 2L16 2M8-10L22-12M14-22L28-26"/><path d="M-4 44L-8 54"/>',
    ink: '<path d="M-16 30H16V6C16-2 8-4 8-10V-16H-8V-10C-8-4-16-2-16 6Z"/><path d="M-10-16H10V-22H-10Z"/><path d="M-16 16H16"/>',
    book: '<path d="M0-12C-12-20-28-20-38-16V22C-28 18-12 18 0 26C12 18 28 18 38 22V-16C28-20 12-20 0-12Z"/><path d="M0-12V26"/><path d="M-30-8C-22-10-12-10-6-6M-30 0C-22-2-12-2-6 2M6-6C12-10 22-10 30-8M6 2C12-2 22-2 30 0"/>',
    seal: (function () { var d = ''; for (var i = 0; i < 16; i++) { var a = (i / 16) * Math.PI * 2, r = i % 2 ? 26 : 30; d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); } return '<path d="' + d + 'Z"/><circle r="18"/><path d="M0-9L2.6-2.6L9 0L2.6 2.6L0 9L-2.6 2.6L-9 0L-2.6-2.6Z"/>'; })(),
    letter: '<rect x="-34" y="-22" width="68" height="44" rx="3"/><path d="M-34-22L0 6L34-22"/><path d="M-34 22L-8 0M34 22L8 0"/>',
    scroll: '<path d="M-26-30H22C30-30 30-18 22-18H-18"/><path d="M-26-30C-34-30-34-18-26-18H-18V30"/><path d="M-18 30H26C34 30 34 18 26 18V-18"/><path d="M-18 30C-26 30-26 18-18 18"/><path d="M-8-6H16M-8 4H16M-8 14H8"/>'
  };
  function deskItem(x, y, s, rot, red, op, name) {
    return '<g class="' + (red ? 'sa-red' : 'sa-ink') + '" transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')" stroke-width="' + (2 / s).toFixed(2) + '" opacity="' + op + '">' + DESK[name] + '</g>';
  }
  function deskSvg(vb, par, items) {
    return '<svg viewBox="' + vb + '" preserveAspectRatio="' + par + '" aria-hidden="true" focusable="false">' + items.map(function (i) { return deskItem.apply(null, i); }).join('') + '</svg>';
  }
  // Three different drawings on each side, in the lower part of the screen; on phones three at the bottom of the page.
  var SIDE_ART = {
    l: deskSvg('0 0 260 900', 'xMidYMax meet', [[120, 440, 1.6, -10, 0, .7, 'quill'], [130, 630, 1.5, 6, 0, .7, 'book'], [120, 810, 1.5, -8, 1, .7, 'seal']]),
    r: deskSvg('0 0 260 900', 'xMidYMax meet', [[135, 450, 1.5, 0, 0, .7, 'ink'], [125, 630, 1.5, -8, 1, .7, 'letter'], [135, 810, 1.5, 6, 0, .7, 'scroll']]),
    bot: deskSvg('0 0 360 150', 'xMidYMax meet', [[70, 80, 1.1, -6, 0, .7, 'book'], [180, 78, 1, 0, 1, .7, 'seal'], [290, 82, 1.05, 4, 0, .7, 'ink']])
  };
  document.addEventListener('DOMContentLoaded', function () {
    ['l', 'r', 'bot'].forEach(function (k) {
      var el = document.createElement('div');
      el.className = 'side-art side-art-' + k;
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = SIDE_ART[k];
      document.body.appendChild(el);
    });
  });

  document.addEventListener('DOMContentLoaded', function () {
    fillLang();
    document.querySelectorAll('[data-set-lang]').forEach(function (b) {
      var on = b.getAttribute('data-set-lang') === lang;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  });

  // ---------- the top bar ----------
  // It goes in as soon as <body> begins, before the browser first draws the page.
  // (Built later, it would appear on top and push the whole page down: a visible jump.)
  var barBuilt = false;
  function buildBar() {
    if (barBuilt || !document.body) return;
    barBuilt = true;
    var here = location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');

    var bar = document.createElement('header');
    bar.className = 'sitebar';

    var brand = document.createElement('a');
    brand.className = 'site-brand';
    brand.href = base;
    brand.innerHTML = '<img src="' + base + 'favicon.svg?v=20261202L" alt="" width="28" height="28"><span>Sharaf Language Lab</span>';

    var nav = document.createElement('nav');
    nav.className = 'site-tabs';
    nav.setAttribute('aria-label', 'Pages');
    PAGES.forEach(function (p) {
      if (p.only && p.only !== lang && here !== base + p.path) return; // a tab for one language only
      var el = document.createElement('a');
      el.className = 'site-tab';
      el.href = base + p.path;
      if (here === base + p.path) { el.classList.add('active'); el.setAttribute('aria-current', 'page'); }
      el.textContent = p.name;
      nav.appendChild(el);
    });

    var sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'theme-switch';
    sw.setAttribute('role', 'switch');
    sw.innerHTML = '<span class="ts-icon ts-sun" aria-hidden="true">' + icon('sun') + '</span><span class="ts-icon ts-moon" aria-hidden="true">' + icon('moon') + '</span><span class="ts-knob" aria-hidden="true"></span>';
    function paint() {
      var dark = root.getAttribute('data-theme') === 'dark';
      sw.setAttribute('aria-checked', dark ? 'true' : 'false');
      sw.setAttribute('aria-label', 'Dark mode');
      sw.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    }
    sw.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem(KEY, next); } catch (e) { /* ignore */ }
      paint();
    });
    paint();

    // Language switch: English / Español
    var ls = document.createElement('div');
    ls.className = 'lang-switch';
    ls.setAttribute('role', 'group');
    ls.setAttribute('aria-label', 'Language to practise');
    Object.keys(LANGS).forEach(function (code) {
      var L = LANGS[code], b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-btn' + (code === lang ? ' on' : '');
      b.setAttribute('aria-pressed', code === lang ? 'true' : 'false');
      b.title = 'Practise ' + L.name;
      b.innerHTML = '<span aria-hidden="true">' + L.flag + '</span> ' + L.native;
      b.addEventListener('click', function () {
        if (code === lang) return;
        try { localStorage.setItem(LANG_KEY, code); } catch (e) { /* ignore */ }
        location.href = location.href.replace(/([?&])lang=(en|es)\b&?/, '$1').replace(/[?&]$/, '');
      });
      ls.appendChild(b);
    });

    // Account button + language switch + theme slider live together in the top-right corner, on every page.
    var right = document.createElement('div');
    right.className = 'site-right';
    // The account corner starts with what this browser remembers (the last signed-in name, or "Sign in"),
    // drawn exactly the way account.js draws it, so nothing moves when account.js takes over.
    var acct = null;
    try { acct = JSON.parse(localStorage.getItem('pewe-acct') || 'null'); } catch (e) { /* ignore */ }
    var slot = document.createElement('div');
    slot.className = 'acct';
    var escH = function (x) { return String(x || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    if (acct && acct.name) {
      slot.innerHTML = '<button type="button" class="acct-btn me" aria-haspopup="true" aria-expanded="false" title="' + escH(acct.name) + '">' +
        '<span class="avatar">' + escH((acct.name[0] || '?').toUpperCase()) + '</span><span class="acct-name">' + escH(acct.name.split(' ')[0]) + '</span></button>';
    } else slot.innerHTML = '<button type="button" class="acct-btn signin">Sign in</button>';
    right.appendChild(slot);
    if (acct && acct.teacher) {
      var tt = document.createElement('a');
      tt.className = 'site-tab teacher-tab';
      tt.href = base + 'teacher/';
      tt.textContent = 'Teacher';
      if (here === base + 'teacher/') { tt.classList.add('active'); tt.setAttribute('aria-current', 'page'); }
      nav.appendChild(tt);
    }
    right.appendChild(sw);
    bar.appendChild(brand);
    bar.appendChild(ls); // its own place in the bar: beside the account button, or on its own row on phones
    bar.appendChild(right);
    bar.appendChild(nav);
    document.body.insertBefore(bar, document.body.firstChild);
    // Let account.js add the Sign in button to this bar.
    // On small screens the tabs scroll sideways: show the current page's tab.
    var act = nav.querySelector('.active');
    if (act && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = act.offsetLeft - nav.offsetLeft - 16;
    window.__peweBar = bar;
    window.__peweBase = base;
    document.dispatchEvent(new CustomEvent('pewe-bar'));
  }
  if (document.body) buildBar();
  else {
    var waitBody = new MutationObserver(function () { if (document.body) { waitBody.disconnect(); buildBar(); } });
    waitBody.observe(document.documentElement, { childList: true });
    document.addEventListener('DOMContentLoaded', buildBar); // safety net
  }
})();

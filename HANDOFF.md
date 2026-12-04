# Sharaf Language Lab — handover for a new Claude Code session

## What it is
A free, browser-only language practice website for **English (American)** and **Spanish (Spain)**, made by Ehsan Sharafian.
Interface text is in English; the learner picks the language to practise.

- Live site: https://ehsansharafianm.github.io/sharaf-language-lab/
- Repo: https://github.com/ehsansharafianm/sharaf-language-lab (branch `main`, GitHub Pages serves `main` directly, no build step)
- Local folder: `~/Documents/sharaf-language-lab`
- Old names (all retired, no redirects): "Practice English with Ehsan" → "Practice with Ehsan" → "Practice with Sharaf" → **Sharaf Language Lab** (current).

## How the owner likes to work
- **Commit and push after every finished, tested step, without asking** (owner's rule since 2026-12-02), then say it is live. The owner checks the real website. Deploying the Cloudflare worker (`npx wrangler deploy`) still needs the owner's OK each time.
- ChatGPT acts as the owner's advisor; Claude is the implementer. Check each piece of advice against the code and say plainly where you disagree.
- Test changes yourself (`tests/`, below) and show screenshots or results; don't ask the owner to check.
- Plain, simple English in the site text and in replies. Short UI copy.
- The owner chooses designs from options: build a small artifact page with a few clear choices, let them pick.
- After a push, bump the `?v=` tags and remind them to press **Cmd + Shift + R** (browsers cache the pages).

## Pages (top-bar order = owner's priority)
1. **Home** `index.html`: welcome line "Listen, repeat and remember. Free English and Spanish practice in your browser.", a navy **Start practising** button (opens Vocabulary), and the four tool cards as a 2 × 2 grid (one column on phones). The big English/Español cards show only until a visitor has picked a language (`<html data-lang-chosen>`, set by `site.js`). The "More soon" tab and card were removed.
2. **Vocabulary** `vocabulary/`: only the learner's own words (no built-in lists).
   - Tabs: **➕ Add word (first, default)**, Learn, Flashcards, Quiz, 📚 My library, ⭐ Sentences.
   - **Add word** (design A, owner's pick 2026-12-03): two big buttons, **Say a word** and **Write a word** (Write opens the box with á é í ó ú ü ñ ¿ ¡ keys); then one word card (correct-spelling tick, the word, Listen / Slowly, the meaning filled in) with **Add to library** and **Try another word**; then "“word” is in your library" with **Add another word** and **Practise with flashcards**. A small line shows "Today n/5 · n-day streak". The owner asked to drop the "passport/stamp" game words, the bonus round, recent stamps and the pronunciation symbols on this screen (they stay on the word's card in My library). Points still count silently. Test: `tests/add-word.mjs`.
   - Spell check: LanguageTool. Meanings: dictionaryapi.dev (English), MyMemory (Spanish → English).
   - ⭐ Sentences: favourite sentences with full shadowing practice (shared engine `shadow-core.js`).
3. **Pronunciation** `pronunciation/`: IPA, syllables, stress, woman/man voices, "Say it" scoring. English IPA from CMU dictionary shards in `pronunciation/data/` (built by `tools/build_pron.py`, lookup in `english.js`); Spanish rules in `spanish.js`.
4. **Shadowing** `shadowing/` (biggest file, `shadowing/app.js`): tabs Shadow a video (first), Shadow a sentence, Shadow a text, My sentences, ⭐ Favorites.
   - **Shadow a video**: YouTube link → captions → sentence-by-sentence listen and repeat, with score, intonation, connected-speech notes, My voice playback.
   - Long videos come in 10-minute parts; From/To times; `t=` in the link is respected.
   - Next/Previous (video), Next sentence (sentence tab) and Skip-while-paused (text tab) **play the sentence, then record** the learner.
   - Captions come from the **Cloudflare Worker** `worker/` (`pewe-captions`, https://pewe-captions.practice-english-ehsan.workers.dev; local dev `npx wrangler dev --port 8787`; deploy `npx wrangler deploy`; Wrangler 4.170.0). It uses YouTube's innertube ANDROID client; params `lang` (en|es), `from`, `to`. YouTube sometimes blocks data-centre addresses: the site then shows a big red error box and offers pasting the transcript.
   - **Word timing from the speech** (2026-12-03): the worker also fetches the automatic-caption track and gives every people-made word the time of the same spoken word (`timeWords` in `worker/src/index.js`; 93–99% matched on test talks). Answer: one piece per word, `timing: "speech"`, `matched`. Cache key `v3`.
   - Sentence edges: start just before the first word but not before the previous sentence ends; end before the next sentence's first word. The sound is muted from the seek until the sentence starts (YouTube can land early). Automatic-only captions split at real pauses.
   - **"Timing off? Fix this sentence"** box: start/end ±0.25 s, join with next, reset. Saved per video in `fixes` (keyed by the sentence's `k` = first word time × 10) and re-applied when captions reload. Old saved videos (no `tv: 2`) are re-timed once on opening, keeping place and scores.
   - Fair-use limit in the worker: 20 new (uncached) caption requests a minute per IP, counted by the `FairUse` Durable Object (`FAIR_USE` in `worker/wrangler.toml`; answer `error: "busy"`, 429; fails open). Live and tested. (Cloudflare's `[[ratelimits]]` binding was tried first: on the live service it answered "ok" to everything.) Each new deploy resets the counters.
   - **Make captions from the sound** (for videos without captions): records the tab's audio (`getDisplayMedia`) and runs Whisper in the browser (`shadowing/whisper-worker.js`, Transformers.js 3.3.3, `onnx-community/whisper-base`, q8, wasm). **Ads are cut out**: it samples the player 5×/s and keeps only stretches where the video clock moves with the recording (`contentSpans`, `cutAudio`).
5. **Dictation** `dictation/`: hear a word, type it (word list `dictation/words.txt`; Spanish accent-letter buttons).
- **Teacher** `teacher/`: dashboard of students, shown only to accounts listed in the Firestore `teachers` collection.

## Shared files
- `site.js`: top bar (brand, page tabs = `PAGES` list, language switch, light/dark switch; built as soon as `<body>` starts, with the account button and Teacher tab drawn from localStorage `pewe-acct`, so nothing jumps), page-tab ARIA and arrow keys for every `.tabs[role=tablist]`, language config `window.PEWE_L` (`?lang=en|es` or localStorage `pewe-lang`), `window.PEWE_KEY()` (adds `-es` to storage keys), **emoji → line-icon swap** (a MutationObserver replaces emoji in buttons/labels with SVG icons), and the **side art** (writing-desk drawings).
- `style.css`: all styles. Design tokens at the top; later sections: "Passport details", "Vocabulary · Add word" (`.aw-*`), "Side art".
- `account.js`: Firebase Auth + Firestore (sign in with Google or email/password; profile menu has **Set a password / Change password**, so Google users can also sign in with email + password). Firestore loads only for signed-in users (`pewe-signed-in` note starts it early); the last signed-in name and teacher role are remembered in `pewe-acct`. Spanish data lives under `es.*` in the user's document. `firebase-config.js` holds the public web config.
- `firestore.rules`: allowed fields `name, email, createdAt, lastActive, words, days, pron, shad, vocab, es`, now with type and size checks (tested on the emulator, 29 checks). **The owner has not published this version yet**: steps in `docs/firebase-and-cloudflare.md` (also how to add or remove a teacher).
- Internal names still use the old `pewe-` prefix (storage keys, worker name, Firebase project `practice-english-with-ehsan`). **Do not rename them**: it would lose users' saved data.

## Look ("Passport" style, chosen by the owner)
- Navy ink `#13203b`, stamp red `#c8102e`, highlighter yellow `#ffd34d`, cool paper `#e9eef4` with faint wavy "security paper" lines. Dark mode: night navy `#0d1424`, red `#ff4d64`.
- Fonts: Bricolage Grotesque (text) + DM Mono (small labels, numbers). A size-matched "Bricolage Fallback" (Arial / Liberation Sans / Helvetica / Roboto) stops text moving when the font loads.
- Link previews: Open Graph / Twitter tags on the five main pages; picture `og-image.png` (navy with a red stamp, 1200 × 630).
- Main buttons are **navy** (the owner tried teal-green and asked to go back to navy).
- Selected page tab: red pill. Scores: round tilted "stamps". Home cards: boarding passes with a torn stub.
- Line icons, no emoji in the UI (flags stay).
- Side art: writing-desk line drawings, **3 different per side** on wide screens (left: quill, book, wax seal; right: inkwell, letter, scroll), lower part of the screen, about 70% opacity; on phones/tablets only 3 at the bottom (book, seal, inkwell), none beside the title.

## Cache busting
Every page loads `style.css?v=…`, `site.js?v=…`, `account.js?v=…`, `app.js?v=…`. After changing a file, bump its tag in every `index.html` that loads it (e.g. `sed -i '' 's/site.js?v=OLD/site.js?v=NEW/'`). Current: style.css `20261206a`, site.js `20261206b`, account.js `20261204c`, app.js of vocabulary, pronunciation and shadowing `20261206a`, shadow-core.js `20261206a`.

## Testing
- **`tests/` (in git, runs on GitHub for every push: `.github/workflows/site-checks.yml`, see the Actions tab).** `cd tests && npm ci && node run.mjs`. Nine files: `layout-shift` (no page jumps while loading, slow network), `home`, `tabs-and-loading`, `account-bar`, `password` (fake Firebase), `add-word` (fake spell checker, dictionary and recognizer), `shadow-timing` (pretend YouTube player and captions), `microphone` (pretend recognizers: Chrome-like, iPhone-like, never-ending, Dictation off, none), `iphone-sound` (pretend iPhone voice with its bugs). They use the site on localhost:8000 if served, else start their own server. puppeteer-core 25.18.1.
- Local server: `python3 -m http.server 8000 --directory ~/Documents/sharaf-language-lab` (also `.claude/launch.json` "site").
- `design-options/` is git-excluded (`.git/info/exclude`): design option pages and local-only tests in `design-options/tests/`:
  - `buttons.mjs` — Shadow a video buttons with the real YouTube player (24 checks; needs the caption worker on :8787)
  - `next-and-ads.mjs` — Next/Skip play-then-record, ad cutting (`--whisper` runs real Whisper)
  - `cls.mjs` — layout-shift numbers per page; `shot-*.mjs` — screenshots (README images: `shot-readme.mjs docs/images`)
- README screenshots live in `docs/images/`; retake them after visual changes.

## Done on 2026-12-02/03 (ChatGPT's review, "batches")
1. Removed "More soon"; accessible tabs; guests no longer load Firestore; Wrangler updated (0 audit warnings).
2. Home layout A + welcome line + link previews (owner's picks: A, 2, Y).
3. Privacy page + "Delete my data" button: **skipped for now by the owner**.
4. No page jumps while loading (top bar early, fallback font); checks on GitHub; Firebase rules written (owner to publish); caption fair-use limit.
7. Reading aloud on iPhone (`site.js`, iPhone/iPad only): stop only when something plays, wait 250 ms after a stop before speaking, unlock the voice on the first tap, resume before speaking, retry once with the iPhone's own voice if nothing starts in 2 s, and a one-time "No sound? silent mode" tip (`.sound-tip`). Test: `tests/iphone-sound.mjs`. Not yet confirmed on the owner's real iPhone.
6. Microphone on iPhone: shared `PEWE_HEAR` / `PEWE_MIC_HELP` in `site.js` (partial results kept, stops by itself, clear iPhone messages such as "Enable Dictation"). Used by Vocabulary and Pronunciation "Say a word/sentence"; Shadowing and Pronunciation recorders ask for partial results. Not yet confirmed on the owner's real iPhone.
5. Shadowing timing from the speech + fix-it box (owner's request).

## Open items
- Owner: publish `firestore.rules` (`docs/firebase-and-cloudflare.md`).
- Not tested on a real Spanish video that has both caption kinds.
- Not done (ChatGPT ideas judged not worth it now): splitting big JS files, minifying, analytics.

## Ideas offered but not built
Other YouTube clients for captions, a "Send to Shadowing" bookmarklet, a paid proxy or transcript API; Spanish scores on the Teacher page; renaming the Cloudflare workers.dev subdomain.

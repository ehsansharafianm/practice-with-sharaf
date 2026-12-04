# Firebase and Cloudflare: steps for the owner

Three short jobs that only the site owner can do, because they happen in the Firebase and Cloudflare accounts.

---

## 1. Publish the new Firebase safety rules (about 5 minutes)

**What it does:** the rules decide what the website may save in a student's account. The new rules keep everything
that works today, and add checks: each field must be the right kind (a list, a date, a short name), with limits far
above normal use. A broken page or a misused account can no longer fill an account with junk.

They were tested on Firebase's own emulator: an account with far more data than any learner has (15 videos of 150
sentences, 3,000 vocabulary words, in English and Spanish, about 850 KB) saves normally; 29 checks passed.
Everything the site has ever saved is allowed, so no student is locked out.

**Steps**

1. Open the rules file on GitHub:
   https://github.com/ehsansharafianm/sharaf-language-lab/blob/main/firestore.rules
   and click the **Copy raw file** button (two squares, top right of the file).
2. Open https://console.firebase.google.com and choose the project **practice-english-with-ehsan**.
3. In the left menu, open **Firestore Database** (under *Build* or *Databases*), then the **Rules** tab at the top.
4. Click inside the rules text, select all (**Cmd + A**), and paste (**Cmd + V**).
5. Click **Publish**. If a red error appears, do not publish; send me a screenshot.

**Check that it works:** on the website, sign in, add one word in Vocabulary, then reload the page. The word is
still there, and the Teacher page shows you as active today.

**Undo (if anything goes wrong):** on the same **Rules** tab, the list of earlier versions is on the left.
Click the version from before today, then **Revert** (or copy it and publish it again).

---

## 2. Add or remove a teacher

A teacher sees every student's words and scores on the Teacher page. Students cannot make themselves teachers.

**Add a teacher**

1. The person signs in on the website once (so they have an account).
2. Firebase console → **Authentication** → **Users**. Find their email and copy their **User UID**
   (the long code in the *User UID* column; hover it to see a copy button).
3. Firebase console → **Firestore Database** → **Data**. Click the **teachers** collection
   (if it is not there: **+ Start collection**, Collection ID `teachers`).
4. **+ Add document**. Document ID: paste the User UID. Add one field: `name` (string) = their name. **Save**.
5. The person signs out and in again. The **Teacher** tab appears in their top bar.

**Remove a teacher:** Firestore Database → Data → **teachers** → click their document → the **⋮** menu →
**Delete document**. A moment after their next page opens, the Teacher tab goes away, and the Teacher page shows them nothing.

---

## 3. Usage limit for the caption service (nothing to click)

**What it does:** the caption service (the Cloudflare Worker that reads YouTube captions) now takes at most
**20 new videos a minute from one computer**. A learner never comes near that (a long video loads one 10-minute
part at a time, and videos loaded in the last day do not count). It stops scripts from using up the free plan or
getting the service blocked by YouTube. A learner who does hit it sees "Too many videos in a short time. Wait a
minute, then try again."

Cloudflare's dashboard rate-limit rules only work for sites on their own domain, and the caption service runs on a
`workers.dev` address, so the limit is part of the service's code: a small counter per visitor (a Cloudflare
"Durable Object", part of the free plan; `FairUse` in `worker/src/index.js`, `FAIR_USE` in `worker/wrangler.toml`).
If the counter ever cannot be reached, the request goes through, so a learner is never blocked by mistake.
It is live since 2026-12-03 (tested: the 21st new request in a minute is refused). Cloudflare's own simpler
"rate limiting" setting was tried first, but on the live service it never refused anything.

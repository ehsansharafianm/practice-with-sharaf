// Runs every site check in this folder, one after another, against the site served at http://localhost:8000.
// Usage (from this folder): npm ci, then: node run.mjs
// If something already serves the site on port 8000 (like "python3 -m http.server 8000"), that is used;
// otherwise a small built-in server serves the repository folder.
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const SHOTS = join(HERE, 'shots');
const TESTS = ['layout-shift.mjs', 'home.mjs', 'tabs-and-loading.mjs', 'account-bar.mjs', 'password.mjs', 'vocab-game.mjs', 'shadow-timing.mjs', 'microphone.mjs', 'iphone-sound.mjs'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm' };

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
      res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
      res.end(await readFile(p));
    } catch (e) { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((ok) => {
    server.once('error', () => { console.log('Using the site already served on port 8000.'); ok(null); });
    server.listen(8000, () => { console.log('Serving the site on http://localhost:8000'); ok(server); });
  });
}

const server = await serve();
await mkdir(SHOTS, { recursive: true });
const failed = [];
for (const t of TESTS) {
  console.log(`\n=== ${t}`);
  const code = await new Promise((ok) => spawn(process.execPath, [join(HERE, t), SHOTS], { stdio: 'inherit', cwd: HERE }).on('exit', ok));
  if (code !== 0) failed.push(t);
}
if (server) server.close();
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : `\nAll ${TESTS.length} test files passed.`);
process.exit(failed.length ? 1 : 0);

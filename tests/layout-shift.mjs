// No page may jump while it loads. First visit on a slow phone-like connection, wide screen and phone:
// the layout shift score (CLS) must stay under 0.05 (Google calls under 0.1 "good").
// Usage: node layout-shift.mjs
import { launch } from './lib.mjs';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const b = await launch();
for (const pg of ['', 'vocabulary/', 'pronunciation/', 'shadowing/', 'dictation/']) {
  for (const [w, h, lbl] of [[1280, 900, 'wide'], [390, 844, 'phone']]) {
    for (const lang of ['en', 'es']) {
      if (lang === 'es' && lbl === 'wide') continue;
      const ctx = await b.createBrowserContext();
      const p = await ctx.newPage();
      await p.setViewport(w < 600 ? { width: w, height: h, isMobile: true, hasTouch: true } : { width: w, height: h });
      await p.setCacheEnabled(false);
      const c = await p.createCDPSession();
      await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
      await p.evaluateOnNewDocument((lang) => {
        localStorage.setItem('pewe-lang', lang);
        window.__shifts = [];
        new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__shifts.push({ v: e.value, src: (e.sources || []).map((s) => s.node ? (s.node.id ? '#' + s.node.id : s.node.className || s.node.nodeName) : '?').slice(0, 3).join(', ') }); })).observe({ type: 'layout-shift', buffered: true });
      }, lang);
      await p.goto('http://localhost:8000/' + pg, { waitUntil: 'networkidle0', timeout: 60000 });
      await new Promise((r) => setTimeout(r, 600));
      const s = await p.evaluate(() => window.__shifts);
      const total = s.reduce((a, e) => a + e.v, 0);
      const worst = s.sort((x, y) => y.v - x.v)[0];
      check(`/${pg} ${lbl} ${lang}: no jump while loading`, total < 0.05, `CLS ${total.toFixed(3)}${worst && worst.v > 0.001 ? ' (most from: ' + worst.src + ')' : ''}`);
      await ctx.close();
    }
  }
}
await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
process.exit(fails ? 1 : 0);

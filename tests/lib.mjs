// Shared bits for the site checks: start Chrome (headless) on this Mac or on GitHub's Linux machines.
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const CHROMES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium-browser', '/usr/bin/chromium'
].filter(Boolean);

export function launch() {
  const executablePath = CHROMES.find((p) => existsSync(p));
  if (!executablePath) throw new Error('Google Chrome not found. Set CHROME_PATH.');
  // GitHub's Linux machines do not allow Chrome's own sandbox.
  const args = process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : [];
  return puppeteer.launch({ executablePath, headless: true, args });
}

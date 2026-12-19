/**
 * Where the local Chrome is, for the tools that drive it (icons, smoke test).
 * @module tools/chrome
 */
import { existsSync } from 'node:fs';

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

/**
 * @returns {string} path of the Chrome executable: $CHROME, else the first installed candidate
 * @throws {Error} when none is found
 */
export function chromePath() {
  const path = process.env.CHROME || CANDIDATES.find((p) => existsSync(p));
  if (!path) throw new Error('Chrome not found; set CHROME=<path to chrome>');
  return path;
}

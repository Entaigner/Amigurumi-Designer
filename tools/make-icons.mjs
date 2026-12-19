/**
 * Renders public/icons/icon.svg to the PNG icons the manifest and iOS need.
 * Run once after changing the SVG (`npm run icons`); the PNGs are committed.
 * Needs a local Chrome (override the path with CHROME=<path>).
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { chromePath } from './chrome.mjs';

const ICONS = fileURLToPath(new URL('../public/icons/', import.meta.url));
/** Maskable icons keep their content inside the central 80 % "safe zone". */
const MASKABLE_SCALE = 0.8;
const BACKGROUND = '#fde8ef';
const OUTPUTS = [
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, scale: MASKABLE_SCALE },
  { file: 'apple-touch-icon.png', size: 180, scale: 1 },
];

const svg = await readFile(`${ICONS}icon.svg`, 'utf8');
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true });
try {
  const page = await browser.newPage();
  for (const { file, size, scale } of OUTPUTS) {
    await page.setViewport({ width: size, height: size });
    const inner = Math.round(size * scale);
    await page.setContent(
      `<body style="margin:0;background:${BACKGROUND};display:grid;place-items:center;height:${size}px">
        <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"
             width="${inner}" height="${inner}"></body>`,
    );
    await page.screenshot({ path: `${ICONS}${file}`, omitBackground: false });
    console.log(`wrote public/icons/${file}`);
  }
} finally {
  await browser.close();
}

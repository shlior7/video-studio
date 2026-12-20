// Renders each beat's on-screen card (shots.json "card": {big, text, src, tone} or {pill}) to a transparent
// 1920x1080 PNG at out/overlays/<id>.png; assemble.mjs slides it in over the beat.
//   node record/overlays.mjs
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const { chromium } = createRequire(join(homedir(), '.demo-recorder/'))('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const beats = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots.filter((s) => s.card);
mkdirSync(join(root, 'out/overlays'), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const s of beats) {
  const url = pathToFileURL(join(here, 'overlays/card.html'));
  url.search = new URLSearchParams(s.card).toString();
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(root, 'out/overlays', s.id + '.png'), omitBackground: true });
  console.log(`✓ card ${s.id}`);
}
await browser.close();

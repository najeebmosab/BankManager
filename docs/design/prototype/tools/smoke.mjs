// Renders prototype screens in installed Microsoft Edge and reports script errors and
// horizontal overflow. Usage: node docs/design/prototype/tools/smoke.mjs [ID,ID] [--shot dir]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const app = new URL('../app.html', import.meta.url).href;
const args = process.argv.slice(2);
const shotAt = args.indexOf('--shot');
const shots = shotAt >= 0 ? args[shotAt + 1] : null;
const only = args[0] && !args[0].startsWith('--') ? args[0].split(',') : null;
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ reducedMotion: 'reduce', locale: 'en-GB' });
const errors = [];
let where = 'boot';
page.on('pageerror', (error) => errors.push(`${where}: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`${where}: ${message.text()}`);
});
await page.goto(app);
const screens = await page.evaluate(() =>
  globalThis.BM.screens.map((s) => ({ id: s.id, states: s.states })),
);
const roles = ['admin', 'manager', 'teller', 'cso', 'auditor', 'support'];
let renders = 0;
for (const screen of screens.filter((s) => !only || only.includes(s.id))) {
  for (const [width, height] of [
    [1440, 900],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const variants = [
      ...screen.states.map((state) => `state=${state}`),
      ...roles.slice(1).map((role) => `role=${role}`),
    ];
    for (const query of variants) {
      where = `${screen.id}?${query}@${width}`;
      await page.evaluate((hash) => {
        globalThis.location.hash = hash;
      }, `/${screen.id}?${query}`);
      await page.waitForTimeout(15);
      renders += 1;
      const overflow = await page.evaluate(() => {
        const root = globalThis.document.documentElement;
        return root.scrollWidth - root.clientWidth;
      });
      if (overflow > 0) errors.push(`${where}: page overflows horizontally by ${overflow}px`);
      if (shots && query === `state=${screen.states[0]}`) {
        await page.screenshot({ path: `${shots}/${screen.id}-${width}.png`, fullPage: true });
      }
    }
  }
}
await browser.close();
console.log(`${screens.length} registered screens, ${renders} renders, ${errors.length} problems`);
for (const line of errors.slice(0, 60)) console.log(line);
process.exitCode = errors.length ? 1 : 0;

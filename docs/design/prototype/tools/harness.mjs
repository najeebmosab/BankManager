// Shared browser setup for the audit tools. One browser at a time, restarted regularly so
// that memory is returned to the system.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { freemem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { sourceHash } from './source-hash.mjs';

const app = new URL('../app.html', import.meta.url).href;
const design = new URL('../../', import.meta.url);
export const path = (relative) => fileURLToPath(new URL(relative, design));
export const reset = process.argv.includes('--reset');
const deadline = Date.now() + Number(process.env.BUDGET_SECONDS || 480) * 1000;

export const viewports = [
  [320, 568],
  [360, 800],
  [375, 667],
  [390, 844],
  [414, 896],
  [430, 932],
  [480, 854],
  [600, 960],
  [640, 900],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160],
];

export async function createHarness() {
  const harness = { page: null, errors: [], where: 'boot', minimumFreeMb: Infinity };
  let browser;
  harness.start = async (options = {}) => {
    await browser?.close();
    browser = await chromium.launch({ channel: 'msedge' });
    const context = await browser.newContext({
      reducedMotion: 'reduce',
      locale: 'en-GB',
      timezoneId: 'Asia/Jerusalem',
      ...options,
    });
    harness.page = await context.newPage();
    harness.page.on('pageerror', (error) =>
      harness.errors.push({ where: harness.where, message: error.message }),
    );
    harness.page.on('console', (message) => {
      if (message.type() === 'error')
        harness.errors.push({ where: harness.where, message: message.text() });
    });
    await harness.page.goto(app);
    await harness.page.evaluate(() => globalThis.document.fonts.ready);
  };
  harness.open = async (id, query = '') => {
    const page = harness.page;
    harness.where = `${id}${query ? '?' + query : ''}@${page.viewportSize().width}`;
    // Leave the screen first so that every visit renders from a clean state.
    await page.evaluate(() => {
      try {
        globalThis.sessionStorage.clear();
      } catch {
        /* a blank page has no storage */
      }
    });
    await page.goto('about:blank');
    await page.goto(`${app}#/${id}${query ? '?' + query : ''}`);
    await page.evaluate(() => globalThis.document.fonts.ready);
    // Measure and capture only after entry animations have finished.
    await page.evaluate(() =>
      Promise.all(
        globalThis.document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => null)),
      ),
    );
  };
  harness.resize = (width, height) => harness.page.setViewportSize({ width, height });
  harness.close = () => browser?.close();
  await harness.start();
  harness.screens = await harness.page.evaluate(() =>
    globalThis.BM.screens.map((s) => ({
      id: s.id,
      kind: s.kind,
      area: s.area,
      layout: s.layout,
      states: s.states,
      permissions: s.permissions,
    })),
  );
  harness.product = harness.screens.filter((s) => s.area !== 'Design system');
  return harness;
}

export const writeResult = (name, data) => {
  mkdirSync(path('quality/results'), { recursive: true });
  writeFileSync(path(`quality/results/${name}.json`), JSON.stringify(data, null, 1) + '\n');
};
export const readResult = (name) =>
  existsSync(path(`quality/results/${name}.json`))
    ? JSON.parse(readFileSync(path(`quality/results/${name}.json`), 'utf8'))
    : null;

/** Runs one unit of work per screen, saving after each, until the time budget is used. */
export async function perScreen(harness, name, list, work) {
  const source = sourceHash();
  const previous = reset ? null : readResult(name);
  if (previous && previous.source !== source)
    console.log(name, 'saved results are of other sources: starting again');
  const saved = previous?.source === source ? previous : { source, screens: {}, errors: [] };
  let sinceRestart = 0;
  for (const screen of list) {
    if (saved.screens[screen.id]) continue;
    if (Date.now() > deadline) break;
    const free = Math.round(freemem() / 1048576);
    // Below this the system may end the process; stop here and resume later.
    if (free < Number(process.env.MIN_FREE_MB || 300)) {
      console.log(name, `paused: ${free} MB free`);
      break;
    }
    harness.minimumFreeMb = Math.min(harness.minimumFreeMb, free);
    if (sinceRestart === 8 || free < 500) {
      await harness.start();
      sinceRestart = 0;
    }
    const before = harness.errors.length;
    saved.screens[screen.id] = await work(screen);
    saved.errors.push(...harness.errors.slice(before));
    saved.generated = new Date().toISOString();
    writeResult(name, saved);
    sinceRestart += 1;
  }
  const done = list.filter((s) => saved.screens[s.id]).length;
  console.log(
    name,
    `${done}/${list.length} screens, script errors ${saved.errors.length}, lowest free memory ${harness.minimumFreeMb} MB`,
  );
  if (done < list.length) {
    console.log('UNFINISHED: run the same command again');
    process.exitCode = 3;
  }
  return saved;
}

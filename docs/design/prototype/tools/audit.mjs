// Renders the prototype in installed Microsoft Edge and runs layout and accessibility
// checks, or captures screenshots. Run from the repository root, one step at a time:
//   node docs/design/prototype/tools/audit.mjs <layout|axe|shots|touch> [--reset]
// `touch` emulates a touch screen (coarse pointer) in Edge; it is not a device test. Run it
// after `shots --reset`, which clears the capture folder that it writes into.
// A run stops after BUDGET_SECONDS (default 480), keeps its progress, and exits with code 3;
// run the same command again to continue. `axe` needs AXE_PATH pointing to axe.min.js.
// Interaction checks are in interaction.mjs. Results: ../../quality/results/
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { createHarness, path, perScreen, reset, viewports } from './harness.mjs';
import { inspectPage } from './inspect-page.mjs';

const step = process.argv[2];
if (!['layout', 'axe', 'shots', 'touch'].includes(step)) {
  console.error('Usage: audit.mjs <layout|axe|shots|touch> [--reset]');
  process.exit(2);
}

// Landscape orientations of phones and tablets, and reflow equivalents of 200% and 400% zoom.
const variants = [
  [320, 256, 'zoom-400'],
  [640, 360, 'zoom-200'],
  [568, 320, 'landscape'],
  [844, 390, 'landscape'],
  [932, 430, 'landscape'],
  [1180, 820, 'landscape'],
];
const allStatesAt = [320, 390, 768, 1440];
// Screens captured at every viewport: one per distinct responsive behaviour.
const representative = [
  'AUTH-01',
  'DSH-01',
  'CUS-01',
  'CUS-02',
  'CUS-D1',
  'ACC-02',
  'TXN-01',
  'TXN-D3',
  'TXN-03',
  'EMP-01',
  'ROL-D1',
  'RPT-01',
  'AUD-01',
  'SET-01',
];

const harness = await createHarness();
const { open, resize } = harness;

if (step === 'layout') {
  const saved = await perScreen(harness, 'layout', harness.product, async (screen) => {
    const records = [];
    const add = async (extra) =>
      records.push({
        id: screen.id,
        state: screen.states[0],
        ...extra,
        issues: await harness.page.evaluate(inspectPage),
      });
    // Dialogs and money screens are checked in every state at the constrained sizes too.
    const everyState = screen.kind === 'dialog' || screen.id.startsWith('TXN-');
    for (const [width, height] of viewports) {
      await resize(width, height);
      const states = allStatesAt.includes(width) ? screen.states : [screen.states[0]];
      for (const state of states) {
        await open(screen.id, `state=${state}`);
        await add({ state, width, height });
      }
    }
    for (const [width, height, variant] of variants) {
      await resize(width, height);
      for (const state of everyState ? screen.states : [screen.states[0]]) {
        await open(screen.id, `state=${state}`);
        await add({ state, width, height, variant });
      }
    }
    for (const role of ['manager', 'teller', 'cso', 'auditor', 'support']) {
      for (const [width, height] of [
        [390, 844],
        [1440, 900],
      ]) {
        await resize(width, height);
        await open(screen.id, `role=${role}`);
        await add({ role, width, height });
      }
    }
    return records;
  });
  const records = Object.values(saved.screens).flat();
  const counts = {};
  records.forEach((r) => r.issues.forEach((i) => (counts[i.type] = (counts[i.type] || 0) + 1)));
  console.log('layout renders', records.length, counts);
}

if (step === 'axe') {
  const axePath = process.env.AXE_PATH;
  if (!axePath || !existsSync(axePath)) {
    console.log('axe NOT_TESTED: AXE_PATH not set');
    process.exitCode = 2;
  } else {
    const saved = await perScreen(harness, 'axe', harness.screens, async (screen) => {
      const records = [];
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        await resize(width, height);
        for (const state of screen.states) {
          await open(screen.id, `state=${state}`);
          await harness.page.addScriptTag({ path: axePath });
          // Loading skeletons and entry fades would otherwise distort contrast.
          await harness.page.waitForTimeout(40);
          const result = await harness.page.evaluate(async () => {
            const out = await globalThis.axe.run(globalThis.document, {
              runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
              // Preloading style sheets is impossible from file:// and only logs errors.
              preload: false,
            });
            return {
              version: globalThis.axe.version,
              violations: out.violations.map((v) => ({
                id: v.id,
                impact: v.impact,
                wcag: v.tags.some((t) => t.startsWith('wcag')),
                help: v.help,
                nodes: v.nodes.slice(0, 4).map((n) => n.target.join(' ')),
                count: v.nodes.length,
              })),
              incomplete: out.incomplete.map((v) => ({ id: v.id, count: v.nodes.length })),
            };
          });
          records.push({ id: screen.id, state, width, ...result });
        }
      }
      return records;
    });
    const records = Object.values(saved.screens).flat();
    const counts = {};
    records.forEach((r) =>
      r.violations.forEach((v) => {
        const key = `${v.id}${v.wcag ? '' : ' (best-practice)'}`;
        counts[key] = (counts[key] || 0) + v.count;
      }),
    );
    console.log('axe scans', records.length, counts);
  }
}

if (step === 'shots') {
  if (reset) {
    rmSync(path('screenshots'), { recursive: true, force: true });
    rmSync(path('responsive-layouts/captures'), { recursive: true, force: true });
  }
  await perScreen(harness, 'shots', harness.screens, async (screen) => {
    const files = [];
    const shoot = async (file, options = {}) => {
      mkdirSync(path(file.slice(0, file.lastIndexOf('/'))), { recursive: true });
      await harness.page.screenshot({
        path: path(file),
        animations: 'disabled',
        type: 'jpeg',
        quality: 68,
        ...options,
      });
      files.push(file);
    };
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      await resize(width, height);
      await open(screen.id);
      await shoot(`screenshots/${screen.id}/default-${width}.jpg`, {
        fullPage: screen.kind !== 'dialog',
      });
    }
    await resize(1440, 900);
    for (const state of screen.states.slice(1)) {
      await open(screen.id, `state=${state}`);
      await shoot(`screenshots/${screen.id}/${state}-1440.jpg`);
    }
    if (representative.includes(screen.id)) {
      for (const [width, height] of viewports) {
        await resize(width, height);
        await open(screen.id);
        await shoot(`responsive-layouts/captures/${screen.id}/${width}x${height}.jpg`);
      }
    }
    if (screen.id === 'DSH-01') {
      await resize(1440, 900);
      for (const role of ['manager', 'teller', 'cso', 'auditor', 'support']) {
        await open(screen.id, `role=${role}`);
        await shoot(`screenshots/roles/DSH-01-${role}-1440.jpg`);
      }
    }
    return files;
  });
}

if (step === 'touch') {
  await harness.start({ hasTouch: true, isMobile: true });
  const saved = await perScreen(
    { ...harness, start: () => harness.start({ hasTouch: true, isMobile: true }) },
    'touch',
    harness.product,
    async (screen) => {
      const records = [];
      const money = screen.id.startsWith('TXN-');
      for (const [width, height] of [
        [390, 844],
        [820, 1180],
      ]) {
        await harness.page.setViewportSize({ width, height });
        for (const state of screen.states) {
          await harness.open(screen.id, `state=${state}`);
          records.push({
            id: screen.id,
            state,
            width,
            height,
            issues: await harness.page.evaluate(inspectPage, { touch: true }),
          });
          if (money && width === 390) {
            mkdirSync(path(`screenshots/${screen.id}`), { recursive: true });
            await harness.page.screenshot({
              path: path(`screenshots/${screen.id}/${state}-390-touch.jpg`),
              animations: 'disabled',
              type: 'jpeg',
              quality: 68,
              fullPage: screen.kind !== 'dialog',
            });
          }
        }
      }
      return records;
    },
  );
  const records = Object.values(saved.screens).flat();
  const counts = {};
  records.forEach((r) => r.issues.forEach((i) => (counts[i.type] = (counts[i.type] || 0) + 1)));
  console.log('touch renders', records.length, counts);
}

await harness.close();

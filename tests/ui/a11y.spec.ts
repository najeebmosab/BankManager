/**
 * axe-core with every rule enabled, on every route and open state. Automation is not a
 * WCAG conformance claim. Level AAA, experimental, and deprecated results are recorded
 * but do not fail a test; everything else does.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { STATES } from './states.js';
import { ALL_ROUTES, animationsDone, appendReport, open } from './support.js';
import { test } from './session.js';

const rules = Object.fromEntries(
  axe.getRules().map((rule) => [rule.ruleId, { enabled: true }] as const),
);
const advisory = new Set(
  axe
    .getRules()
    .filter((rule) =>
      rule.tags.some((tag) => ['wcag2aaa', 'experimental', 'deprecated'].includes(tag)),
    )
    .map((rule) => rule.ruleId),
);

/** Contrast of elements axe could not decide, from computed colors of solid layers. */
function measureContrast(page: Page, selectors: string[]) {
  return page.evaluate((targets) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return [];
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255] as const;
    };
    const luminance = (channels: readonly number[]) => {
      const [r = 0, g = 0, b = 0] = channels.map((value) => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return targets.flatMap((target) => {
      const element = document.querySelector<HTMLElement>(target);
      if (!element) return [];
      let background: readonly number[] | null = null;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        if (color[3] > 0.99) {
          background = color;
          break;
        }
      }
      const style = getComputedStyle(element);
      const a = luminance(rgba(style.color));
      const b = luminance(background ?? [255, 255, 255]);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return [
        {
          target,
          text: element.textContent.trim().slice(0, 40),
          ratio: Math.round(ratio * 100) / 100,
          fontSize: style.fontSize,
          disabled: element.closest(':disabled, [aria-disabled="true"]') !== null,
        },
      ];
    });
  }, selectors);
}

async function scan(page: Page, label: string, width: number) {
  await animationsDone(page);
  const result = await new AxeBuilder({ page }).options({ rules }).analyze();
  const summary = (entries: typeof result.violations) =>
    entries.map((entry) => ({
      rule: entry.id,
      impact: entry.impact,
      advisory: advisory.has(entry.id),
      help: entry.help,
      count: entry.nodes.length,
      nodes: entry.nodes.slice(0, 6).map((node) => ({
        target: node.target.join(' '),
        why: node.failureSummary?.slice(0, 300),
      })),
    }));
  const undecidedContrast = result.incomplete
    .filter((entry) => entry.id.startsWith('color-contrast'))
    .flatMap((entry) => entry.nodes.map((node) => String(node.target[0])));
  const measured = await measureContrast(page, [...new Set(undecidedContrast)]);
  appendReport('axe.jsonl', {
    label,
    width,
    passes: result.passes.length,
    violations: summary(result.violations),
    incomplete: summary(result.incomplete),
    measuredContrast: measured,
  });
  const blocking = result.violations
    .filter((entry) => !advisory.has(entry.id))
    .map((entry) => ({
      rule: entry.id,
      impact: entry.impact,
      targets: entry.nodes.slice(0, 5).map((node) => node.target.join(' ')),
    }));
  expect.soft(blocking, `${label} at ${width}px`).toEqual([]);
}

// Entrance animations would otherwise be measured half transparent.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test.describe(`axe ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const route of ALL_ROUTES) {
      test(`route ${route}`, async ({ page }) => {
        await open(page, route);
        await scan(page, route, viewport.width);
      });
    }

    for (const state of STATES) {
      if (state.maxWidth !== undefined && viewport.width > state.maxWidth) continue;
      test(`state ${state.name}`, async ({ page }) => {
        await state.show(page);
        await scan(page, `state:${state.name}`, viewport.width);
      });
    }
  });
}

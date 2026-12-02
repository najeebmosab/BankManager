/**
 * A Tab-only pass over every route: every control is reached, the order follows the
 * document, and the focused control is in view, not covered, and shows the focus ring
 * with at least 3:1 contrast against what surrounds it.
 */
import { expect, type Page } from '@playwright/test';
import { AUTH_STATES } from './auth-states.js';
import { ALL_ROUTES, appendReport, focused, open } from './support.js';
import { test } from './session.js';

/** Numbers the elements that should be reachable with Tab, in document order. */
function markTabbable(page: Page) {
  return page.evaluate(() => {
    const candidates = document.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex]',
    );
    const names: string[] = [];
    const radioGroups = new Set<Element>();
    for (const element of candidates) {
      if (element.matches(':disabled') || element.closest('[inert], [aria-hidden="true"]')) {
        continue;
      }
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      // A radio group or tab list is one stop, whichever of its items holds it. Its
      // container only passes focus on to an item.
      if (element.matches('[role="radiogroup"], [role="tablist"]')) continue;
      const group =
        element.matches('[role="radio"], [role="tab"]') &&
        element.closest('[role="radiogroup"], [role="tablist"]');
      if (group) {
        if (radioGroups.has(group)) continue;
        radioGroups.add(group);
      } else if (element.tabIndex < 0) continue;
      const target = group instanceof HTMLElement ? group : element;
      target.dataset['tabStop'] = String(names.length);
      const name = element.getAttribute('aria-label') ?? element.textContent;
      names.push(`<${element.tagName.toLowerCase()}> ${name.trim().slice(0, 40)}`);
    }
    return {
      names,
      positive: document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')
        .length,
    };
  });
}

function inspectFocus(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement) || element === document.body) return null;
    const stop =
      element.dataset['tabStop'] ??
      element.closest<HTMLElement>(
        '[role="radiogroup"][data-tab-stop], [role="tablist"][data-tab-stop]',
      )?.dataset['tabStop'];
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const problems: string[] = [];
    const ringed = style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 2;
    if (!ringed) problems.push(`no focus ring (${style.outlineStyle} ${style.outlineWidth})`);
    if (rect.bottom > innerHeight + 1 || rect.top < -1 || rect.right > innerWidth + 1) {
      // A region taller than the viewport cannot be wholly visible.
      if (rect.height <= innerHeight) problems.push('not wholly in the viewport');
    }
    if (rect.height <= innerHeight) {
      const x = Math.min(Math.max(rect.x + Math.min(rect.width / 2, 12), 0), innerWidth - 1);
      const y = Math.min(Math.max(rect.y + rect.height / 2, 0), innerHeight - 1);
      const hit = document.elementFromPoint(x, y);
      const own =
        element.contains(hit) ||
        (hit?.closest('label') !== null &&
          element.id !== '' &&
          hit?.closest('label')?.htmlFor === element.id);
      if (!own) problems.push(`covered by <${hit?.tagName.toLowerCase() ?? 'nothing'}>`);
    }
    if (ringed) {
      const canvas = document
        .createElement('canvas')
        .getContext('2d', { willReadFrequently: true });
      const rgba = (color: string) => {
        if (!canvas) return [0, 0, 0, 0];
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        return [...canvas.getImageData(0, 0, 1, 1).data];
      };
      const luminance = (values: number[]) => {
        const [r = 0, g = 0, b = 0] = values.slice(0, 3).map((value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let background = [255, 255, 255, 255];
      // The ring is offset, so it lies on the parent's surface.
      for (let node = element.parentElement; node; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        if ((color[3] ?? 0) > 250) {
          background = color;
          break;
        }
      }
      const a = luminance(rgba(style.outlineColor));
      const b = luminance(background);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3) problems.push(`ring contrast ${ratio.toFixed(2)} (${style.outlineColor})`);
    }
    return { stop: stop === undefined ? null : Number(stop), problems };
  });
}

/** One full pass from wherever Tab starts, reported and asserted. */
async function tabPass(page: Page, route: string, width: number) {
  const { names, positive } = await markTabbable(page);
  expect(positive, 'no positive tabindex').toBe(0);
  const reached: number[] = [];
  const problems: string[] = [];
  // Date fields have several stops inside one element.
  for (let step = 0; step < names.length * 4 + 10; step += 1) {
    await page.keyboard.press('Tab');
    const state = await inspectFocus(page);
    if (!state) {
      if (reached.length > 0) break;
      continue;
    }
    if (state.stop === null) continue;
    if (reached.at(-1) === state.stop) continue;
    if (reached.includes(state.stop)) break;
    reached.push(state.stop);
    problems.push(
      ...state.problems.map((problem) => `${names[state.stop ?? 0] ?? '?'}: ${problem}`),
    );
  }
  const missed = names.filter((_, index) => !reached.includes(index));
  const ordered = reached.every((stop, index) => stop > (reached[index - 1] ?? -1));
  appendReport('keyboard.jsonl', {
    width,
    route,
    stops: names.length,
    reached: reached.length,
    ordered,
    missed,
    problems,
  });
  expect.soft(missed, 'controls never reached with Tab').toEqual([]);
  expect.soft(ordered, `Tab follows document order: ${reached.join(',')}`).toBe(true);
  expect(problems).toEqual([]);
}

/** Makes the next Tab start at the top of the document, wherever the focus was. */
function startAtTop(page: Page) {
  return page.evaluate(() => {
    const marker = document.createElement('span');
    marker.tabIndex = -1;
    document.body.prepend(marker);
    marker.focus();
    marker.remove();
  });
}

/**
 * Where the focus is when an authentication or restore state appears. States that are
 * not listed move it nowhere in particular and only get the Tab pass.
 */
const ARRIVAL_FOCUS: Readonly<Record<string, string>> = {
  'auth-sign-in': 'body',
  'auth-forgot': 'body',
  'auth-sign-in-error': 'input:',
  'auth-signed-out': 'h1:Sign in',
  'auth-session-expired': 'h1:Sign in',
  'auth-forgot-sent': 'h1:Check your email',
  'auth-reset-invalid': 'h1:This link cannot be used',
  'auth-reset-success': 'h1:Password saved',
  'session-restoring': 'body',
  'session-restoring-slow': 'body',
  'session-unavailable': 'h1:The service is temporarily unavailable',
  'session-restore-failed': 'h1:Your session could not be restored',
};

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test.describe(`keyboard ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const route of ALL_ROUTES) {
      test(`Tab pass ${route}`, async ({ page }) => {
        await open(page, route);
        await tabPass(page, route, viewport.width);
      });
    }

    for (const state of AUTH_STATES) {
      test(`Tab pass state ${state.name}`, async ({ page }) => {
        await state.show(page);
        const arrival = ARRIVAL_FOCUS[state.name];
        if (arrival !== undefined) await expect.poll(() => focused(page)).toBe(arrival);
        await startAtTop(page);
        await tabPass(page, `state:${state.name}`, viewport.width);
      });
    }
  });
}

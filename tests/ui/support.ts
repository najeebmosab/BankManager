/** Shared fixtures and in-page checks of the client browser verification suite. */
import { expect, type Locator, type Page, type Request } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const SHELL_ROUTES = [
  '/',
  '/customers',
  '/accounts',
  '/transactions',
  '/employees',
  '/roles',
  '/reports',
  '/audit-logs',
  '/settings',
  '/customers/example',
  '/accounts/example',
  '/profile',
  '/403',
  '/no-such-page',
] as const;

export const SECTIONS = [
  'buttons',
  'actions',
  'data-display',
  'feedback',
  'states',
  'form-fields',
  'form-validation',
  'filter-controls',
  'dialogs',
  'data-table',
  'data-table-states',
  'page-header',
  'application-shell',
] as const;

export const SECTION_ROUTES = SECTIONS.map((section) => `/showcase/${section}`);
export const ALL_ROUTES: readonly string[] = [...SHELL_ROUTES, ...SECTION_ROUTES];

/** The widths of docs/progress/STAGE_03B_PLAN.md section 6, plus landscape and short. */
export const VIEWPORTS = [
  [320, 640],
  [360, 740],
  [390, 844],
  [430, 932],
  [640, 960],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [3840, 2160],
  [844, 390],
  [1280, 420],
] as const;

const REPOSITORY = path.resolve(import.meta.dirname, '../..');
export const CAPTURES = path.join(REPOSITORY, 'test-results', 'ui-captures');
export const REPORTS = path.join(REPOSITORY, 'test-results', 'ui-reports');
export const CLIENT_DIST = path.join(REPOSITORY, 'client', 'dist');

export function writeReport(name: string, data: unknown): void {
  mkdirSync(REPORTS, { recursive: true });
  writeFileSync(path.join(REPORTS, name), `${JSON.stringify(data, null, 2)}\n`);
}

export function appendReport(name: string, data: unknown): void {
  mkdirSync(REPORTS, { recursive: true });
  appendFileSync(path.join(REPORTS, name), `${JSON.stringify(data)}\n`);
}

/** Uncaught exceptions, console errors, and console warnings of one page. */
export function collectBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    const type = message.type();
    // Motion for React says this in development whenever reduced motion is emulated.
    if (message.text().startsWith('You have Reduced Motion enabled')) return;
    if (type === 'error' || type === 'warning') {
      errors.push(`${type} on ${new URL(page.url()).pathname}: ${message.text()}`);
    }
  });
  return errors;
}

export async function frames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

export interface SettleOptions {
  /** `false` only to show the session restore screen itself, which keeps it open. */
  pastRestore?: boolean;
}

/** Waits until the page has its heading, fonts, and any simulated first load. */
export async function settle(
  page: Page,
  { pastRestore = true }: SettleOptions = {},
): Promise<void> {
  // The session restore screen has its own (visually hidden) h1; the page's heading
  // replaces it only once the shell and the page's code have loaded.
  if (pastRestore) {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Restoring your session' }),
    ).toHaveCount(0);
  }
  await expect(page.locator('h1').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  if (new URL(page.url()).pathname === '/showcase/data-table') {
    await expect(page.getByRole('navigation', { name: 'Pagination' })).toBeVisible();
  }
  await frames(page);
}

/**
 * Opens a page. When the host's network changes, the browser cancels the module
 * requests of a page that is loading, and nothing renders. Only for that error is the
 * page loaded once more, with a note in the output; every other failure stands.
 */
export async function open(page: Page, url: string, options: SettleOptions = {}): Promise<void> {
  const seen = { networkChanged: false };
  const watch = (request: Request) => {
    seen.networkChanged ||= request.failure()?.errorText === 'net::ERR_NETWORK_CHANGED';
  };
  page.on('requestfailed', watch);
  try {
    await page.goto(url);
    await settle(page, options);
  } catch (error) {
    if (!seen.networkChanged) throw error;
    console.warn(`Reloading ${url} once after net::ERR_NETWORK_CHANGED.`);
    await page.reload();
    await settle(page, options);
  } finally {
    page.off('requestfailed', watch);
  }
}

/** Entrance animations move elements; wait for the finite ones before measuring. */
export async function animationsDone(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
  await frames(page);
}

export async function box(locator: Locator) {
  const value = await locator.boundingBox();
  if (!value) throw new Error('The element has no box.');
  return value;
}

export interface LayoutProblems {
  /** Pixels by which the document is wider than the viewport. */
  pageOverflow: number;
  problems: string[];
}

/**
 * Page-level horizontal overflow, and controls that are off screen, cut by a
 * non-scrolling ancestor, or whose own content does not fit. Content inside a region
 * that scrolls horizontally on purpose is allowed.
 */
export function inspectLayout(page: Page): Promise<LayoutProblems> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const problems: string[] = [];
    const describe = (element: Element) => {
      const text = (element.getAttribute('aria-label') ?? element.textContent).trim();
      return `<${element.tagName.toLowerCase()}> "${text.slice(0, 50)}"`;
    };
    const selector = [
      'a[href]',
      'button',
      'input',
      'select',
      'textarea',
      '[role="combobox"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="tab"]',
      'h1',
      'h2',
      'h3',
      'p',
      'td',
      'th',
      'dt',
      'dd',
    ].join(',');
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const rect = element.getBoundingClientRect();
      // Visually hidden content, and the skip link while it is parked above the page.
      if (rect.width <= 1 || rect.height <= 1 || rect.bottom <= 0) continue;
      if (element.closest('.sr-only')) continue;
      let scrolls = false;
      let cutBy: Element | null = null;
      for (let node = element.parentElement; node && node !== document.body;) {
        const style = getComputedStyle(node);
        const bounds = node.getBoundingClientRect();
        const outside = rect.left < bounds.left - 1 || rect.right > bounds.right + 1;
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
          scrolls = true;
          break;
        }
        if (outside && (style.overflowX === 'hidden' || style.overflowX === 'clip')) {
          // An ellipsis is a deliberate truncation.
          if (style.textOverflow !== 'ellipsis') cutBy = node;
          break;
        }
        node = node.parentElement;
      }
      if (scrolls) continue;
      if (rect.left < -1 || rect.right > width + 1) {
        problems.push(
          `${describe(element)} is off screen (${Math.round(rect.left)}..${Math.round(rect.right)} of ${width})`,
        );
      }
      if (cutBy) problems.push(`${describe(element)} is cut by ${describe(cutBy)}`);
      const style = getComputedStyle(element);
      const isControl = element.matches('a[href], button, [role="combobox"], [role="tab"]');
      if (
        isControl &&
        style.display !== 'inline' &&
        style.textOverflow !== 'ellipsis' &&
        element.clientWidth > 0 &&
        element.scrollWidth > element.clientWidth + 1
      ) {
        problems.push(
          `${describe(element)} content is wider than the control (${element.scrollWidth} > ${element.clientWidth})`,
        );
      }
    }
    return { pageOverflow: root.scrollWidth - width, problems: [...new Set(problems)] };
  });
}

/** A short description of the focused element. */
export function focused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return 'body';
    const text = (element.getAttribute('aria-label') ?? element.textContent).trim();
    return `${element.tagName.toLowerCase()}:${text.slice(0, 60)}`;
  });
}

/** Counts `setTimeout` calls with this delay (the showcase simulates requests with it). */
export async function countTimers(page: Page, delay: number): Promise<void> {
  await page.addInitScript((wanted) => {
    const original = window.setTimeout.bind(window);
    const counted = (handler: TimerHandler, timeout?: number, ...rest: unknown[]) => {
      if (timeout === wanted) {
        const root = document.documentElement;
        root.dataset['requests'] = String(Number(root.dataset['requests'] ?? '0') + 1);
      }
      return original(handler, timeout, ...rest);
    };
    Object.assign(window, { setTimeout: counted });
  }, delay);
}

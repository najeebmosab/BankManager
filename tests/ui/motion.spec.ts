/** T-UI-06: normal durations from the tokens; reduced motion removes movement. */
import { expect, type Locator, type Page } from '@playwright/test';
import { AUTH_STATES } from './auth-states.js';
import { open } from './support.js';
import { test } from './session.js';

test.use({ viewport: { width: 1440, height: 900 } });

const style = (locator: Locator) =>
  locator.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      name: computed.animationName,
      duration: computed.animationDuration,
      iterations: computed.animationIterationCount,
      delay: computed.animationDelay,
      transition: computed.transitionDuration,
    };
  });

/** Elements with a transition or an animation longer than 1ms. */
const moving = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('*')].flatMap((node) => {
      const computed = getComputedStyle(node);
      const longest = (value: string) => Math.max(...value.split(',').map(Number.parseFloat));
      const slow =
        longest(computed.transitionDuration) > 0 ||
        (computed.animationName !== 'none' &&
          (longest(computed.animationDuration) > 0.001 ||
            computed.animationIterationCount.includes('infinite')));
      return slow ? [node.outerHTML.slice(0, 120)] : [];
    }),
  );

/** Samples the page wrapper on every frame after a client-side navigation. */
async function sampleTransition(page: Page) {
  await open(page, '/');
  return page.evaluate(async () => {
    const samples: { opacity: number; transform: string }[] = [];
    const link = [...document.querySelectorAll<HTMLAnchorElement>('aside a')].find(
      (node) => node.getAttribute('href') === '/reports',
    );
    link?.click();
    const end = performance.now() + 900;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      const heading = document.querySelector('main h1');
      // The page transition wraps the heading; a banner container may precede it.
      const wrapper = heading?.closest('main > div > div');
      if (heading?.textContent !== 'Reports' || !wrapper) continue;
      const computed = getComputedStyle(wrapper);
      samples.push({ opacity: Number(computed.opacity), transform: computed.transform });
    }
    return samples;
  });
}

test.describe('normal motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('buttons, navigation, and the sidebar use their durations', async ({ page }) => {
    await open(page, '/showcase/buttons');
    const button = page.getByRole('button', { name: 'Primary', exact: true }).first();
    expect((await style(button)).transition).toContain('0.15s');
    const spinner = page.locator('.animate-spin').first();
    expect(await style(spinner)).toMatchObject({
      name: 'bm-spin',
      duration: '0.9s',
      iterations: 'infinite',
    });
    await open(page, '/');
    expect(
      (await style(page.locator('main').locator('xpath=../..'))).transition,
      'sidebar width',
    ).toBe('0.25s');
  });

  test('dialog, sheet, drawer, menu, toast, and skeleton animations', async ({ page }) => {
    await open(page, '/showcase/dialogs');
    await page.getByRole('button', { name: 'Open md' }).click();
    expect(await style(page.getByRole('dialog'))).toMatchObject({
      name: 'bm-enter',
      duration: '0.22s',
    });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open md' }).click();
    expect(await style(page.getByRole('dialog'))).toMatchObject({
      name: 'bm-rise',
      duration: '0.22s',
    });
    await open(page, '/');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    expect(await style(page.getByRole('dialog'))).toMatchObject({
      name: 'bm-slide',
      duration: '0.25s',
    });
    await page.keyboard.press('Escape');
    await page.locator('button[aria-label$="account menu"]').click();
    expect(await style(page.getByRole('menu'))).toMatchObject({
      name: 'bm-enter',
      duration: '0.15s',
    });
    await open(page, '/showcase/states');
    expect(await style(page.locator('.animate-pulse').first())).toMatchObject({
      name: 'bm-pulse',
      iterations: 'infinite',
    });
  });

  test('a new page fades and rises, then rests without a transform', async ({ page }) => {
    const samples = await sampleTransition(page);
    expect(samples.length).toBeGreaterThan(3);
    expect(Math.min(...samples.map((sample) => sample.opacity))).toBeLessThan(0.9);
    expect(samples.at(-1)).toEqual({ opacity: 1, transform: 'none' });
  });
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a new page appears at once', async ({ page }) => {
    const samples = await sampleTransition(page);
    expect(samples.length).toBeGreaterThan(3);
    expect(samples.filter((sample) => sample.opacity < 1 || sample.transform !== 'none')).toEqual(
      [],
    );
  });

  test('nothing moves longer than 1ms, including open overlays', async ({ page }) => {
    for (const url of ['/', '/showcase/buttons', '/showcase/states', '/showcase/feedback']) {
      await open(page, url);
      expect(await moving(page), url).toEqual([]);
    }
    await page.getByRole('button', { name: 'Show success message' }).click();
    expect(await moving(page), 'toast').toEqual([]);
    await open(page, '/showcase/dialogs');
    await page.getByRole('button', { name: 'Open lg' }).click();
    expect(await style(page.getByRole('dialog'))).toMatchObject({
      duration: '0.001s',
      iterations: '1',
      delay: '0s',
    });
    expect(await moving(page), 'dialog').toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    expect(await moving(page), 'drawer').toEqual([]);
  });

  for (const name of [
    'auth-session-expired',
    'auth-sign-in-submitting',
    'auth-forgot-sent',
    'auth-reset-success',
    'session-restoring',
  ]) {
    test(`nothing moves longer than 1ms on ${name}`, async ({ page }) => {
      const state = AUTH_STATES.find((candidate) => candidate.name === name);
      if (!state) throw new Error(`Unknown state ${name}`);
      await state.show(page);
      expect(await moving(page)).toEqual([]);
    });
  }

  test('the spinner does not repeat and progress stays readable', async ({ page }) => {
    await open(page, '/showcase/buttons');
    expect(await style(page.locator('.animate-spin').first())).toMatchObject({
      duration: '0.001s',
      iterations: '1',
    });
    await expect(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
  });
});

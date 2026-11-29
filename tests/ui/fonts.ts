import { expect, type Page } from '@playwright/test';
import { appendReport, open } from './support.js';

export async function verifyFontsAndNetwork(
  page: Page,
  baseURL: string,
  routes: readonly string[],
): Promise<void> {
  const origin = new URL(baseURL).origin;
  const external: string[] = [];
  const fonts: { url: string; status: number }[] = [];
  const failed: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.host !== new URL(origin).host) {
      external.push(request.url());
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    if (response.request().resourceType() === 'font') {
      fonts.push({ url: response.url(), status: response.status() });
    }
  });
  for (const route of routes) await open(page, route);
  await open(page, '/');

  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      body: getComputedStyle(document.body).fontFamily,
      faces: [...document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family),
    };
  });
  expect(loaded.body).toMatch(/^"?Inter/);
  expect(loaded.faces.some((family) => family.includes('Inter'))).toBe(true);

  // What the browser really drew the heading with, not only what CSS asked for.
  const session = await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const { root } = await session.send('DOM.getDocument');
  const { nodeId } = await session.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: 'h1',
  });
  const { fonts: drawn } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
  appendReport('fonts.jsonl', { baseURL, loaded, fonts, drawn, external, failed });
  expect(drawn.map((font) => ({ family: font.familyName, custom: font.isCustomFont }))).toEqual([
    { family: expect.stringContaining('Inter') as unknown, custom: true },
  ]);

  expect(fonts.length, 'a font file was downloaded').toBeGreaterThan(0);
  expect(fonts.every((font) => font.url.startsWith(origin) && font.status < 400)).toBe(true);
  expect(external, 'requests to other hosts').toEqual([]);
  expect(failed, 'failed requests').toEqual([]);
}

import { waitFor } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { REPORT_LABEL } from './error-reporting';

// The real entry point, with only the pages replaced by one that fails.
const SECRET = 'Synthetic-Passw0rd!42';

vi.mock('@/styles/globals.css', () => ({}));
vi.mock('@/app/routes', async () => {
  const { createElement } = await import('react');
  const { RouteErrorPage } = await import('@/features/system/RouteErrorPage');
  const Broken = (): never => {
    throw new Error(SECRET, { cause: SECRET });
  };
  return {
    routes: [
      {
        path: '*',
        element: createElement(Broken),
        errorElement: createElement(RouteErrorPage),
      },
    ],
  };
});

beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

it('connects the safe reporter to the root, the router, and the window', async () => {
  const calls: unknown[][] = [];
  for (const method of ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      calls.push(args);
    });
  }
  const container = document.body.appendChild(document.createElement('div'));
  container.id = 'root';

  await import('@/main');
  await waitFor(
    () => {
      expect(calls).toHaveLength(2);
    },
    { timeout: 5000 },
  );
  const event = new ErrorEvent('error', { cancelable: true, error: new Error(SECRET) });
  window.dispatchEvent(event);

  expect(event.defaultPrevented).toBe(true);
  expect(calls.map(([label]) => label)).toStrictEqual([REPORT_LABEL, REPORT_LABEL, REPORT_LABEL]);
  expect(calls.map(([, report]) => report)).toEqual(
    expect.arrayContaining(
      ['route', 'react-caught', 'window-error'].map((source) => ({
        source,
        kind: 'error',
        name: 'Error',
      })),
    ),
  );
  // Every report is exactly the three safe fields checked above.
  expect(JSON.stringify(calls)).not.toContain(SECRET);
}, 20_000);

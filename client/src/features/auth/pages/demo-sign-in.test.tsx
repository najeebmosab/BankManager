/** The hosted demo's role chooser, on the real routes and session, against a scripted API. */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/AppProviders';
import { createQueryClient } from '@/app/query-client';
import { routes } from '@/app/routes';
import { createTestSession, credentials, fakeApi, ok, refusal } from '@/test/session';
import { SessionProvider } from '../SessionProvider';

const CONFIG = 'GET /demo/config';
const ENTER = 'POST /demo/session';
const REFRESH = 'POST /auth/refresh';
const PERSONAS = [
  { key: 'manager', title: 'Bank Manager', summary: 'Oversees everything.' },
  { key: 'auditor', title: 'Auditor', summary: 'Read-only.' },
];

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

function renderDemo(api: ReturnType<typeof fakeApi>) {
  const router = createMemoryRouter(routes, { initialEntries: ['/login'] });
  render(
    <AppProviders queryClient={createQueryClient()}>
      <SessionProvider controller={createTestSession(api)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </AppProviders>,
  );
  return router;
}

const apiWith = (extra: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    [REFRESH]: () => refusal(401, 'UNAUTHENTICATED'),
    [CONFIG]: () => ok({ enabled: true, personas: PERSONAS }),
    ...extra,
  });

describe('hosted demo entry', () => {
  it('shows the synthetic-data notice and one button per role, with no password form', async () => {
    renderDemo(apiWith());
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Explore the demo' }),
    ).toBeVisible();
    expect(screen.getByText('Synthetic data and simulated money')).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Explore as Bank Manager' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Explore as Auditor' })).toBeVisible();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByText('Forgot your password?')).toBeNull();
  });

  it('enters as the chosen role without sending any credentials', async () => {
    const api = apiWith({ [ENTER]: () => ok(credentials()) });
    renderDemo(api);
    await userEvent.click(await screen.findByRole('button', { name: 'Explore as Auditor' }));
    await waitFor(() => {
      expect(api.sent.some(({ method, path }) => `${method} ${path}` === ENTER)).toBe(true);
    });
    const sent = api.sent.find(({ method, path }) => `${method} ${path}` === ENTER);
    expect(JSON.parse(sent?.body ?? 'null')).toStrictEqual({ persona: 'auditor' });
  });

  it('says so when the demo cannot be opened', async () => {
    renderDemo(apiWith({ [ENTER]: () => refusal(503, 'DEMO_UNAVAILABLE') }));
    await userEvent.click(await screen.findByRole('button', { name: 'Explore as Bank Manager' }));
    expect(await screen.findByText('Could not open the demo')).toBeVisible();
  });

  it('is not used in an ordinary build', async () => {
    vi.stubEnv('VITE_DEMO_MODE', '');
    const api = fakeApi({ [REFRESH]: () => refusal(401, 'UNAUTHENTICATED') });
    renderDemo(api);
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    expect(api.sent.some(({ path }) => path === '/demo/config')).toBe(false);
  });
});

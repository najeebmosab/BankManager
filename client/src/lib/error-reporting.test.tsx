import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createQueryClient } from '@/app/query-client';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Form } from '@/components/forms/Form';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { TextField } from '@/components/forms/TextField';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { RouteErrorPage } from '@/features/system/RouteErrorPage';
import { ApiError, createApiClient } from './api-client';
import {
  installGlobalErrorReporting,
  REPORT_LABEL,
  reportRouteError,
  reportUnexpectedError,
  rootErrorHandlers,
} from './error-reporting';

// Synthetic values only.
const SECRETS = {
  password: 'Synthetic-Passw0rd!42',
  accessToken: 'eyJzeW50aGV0aWMiOjF9.ACCESS-SYNTHETIC.sig',
  refreshToken: 'REFRESH-SYNTHETIC-9f8e7d6c5b4a',
  authorization: 'Bearer AUTHZ-SYNTHETIC-0011',
  iban: 'XX00SYNT0000123456789012',
  accountNumber: '4000009876543210',
  person: 'Zainab Synthetic',
  personCode: 'ZAINAB_SYNTHETIC',
  email: 'zainab.synthetic@example.test',
} as const;

const EVERYTHING = Object.values(SECRETS).join(' | ');
const REQUEST_ID = 'req_3f2b8c1e-9a4d-4e7b-8c2a-1d5f6a7b8c9d';

/** A value carrying every secret in every place an error can hold data. */
function sensitiveError(): Error {
  const error = new Error(EVERYTHING, { cause: new Error(EVERYTHING) });
  error.name = SECRETS.person;
  error.stack = `Error: ${EVERYTHING}\n    at ${SECRETS.email} (/?token=${SECRETS.accessToken})`;
  return Object.assign(error, {
    code: SECRETS.iban,
    requestId: SECRETS.accountNumber,
    status: SECRETS.accountNumber,
    config: { headers: { Authorization: SECRETS.authorization }, data: { ...SECRETS } },
    response: { body: EVERYTHING },
    [SECRETS.email]: SECRETS.password,
  });
}

const consoleMethods = [
  'assert',
  'count',
  'debug',
  'dir',
  'dirxml',
  'error',
  'group',
  'groupCollapsed',
  'info',
  'log',
  'table',
  'timeLog',
  'trace',
  'warn',
] as const;

let calls: unknown[][] = [];

beforeEach(() => {
  calls = [];
  for (const method of consoleMethods) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      calls.push(args);
    });
  }
});

/** Every string reachable from a value, including non-enumerable properties. */
function dump(value: unknown, seen = new Set<unknown>()): string {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
    return String(value);
  }
  if (seen.has(value)) return '';
  seen.add(value);
  return Reflect.ownKeys(value)
    .map((key) => `${String(key)}=${dump(Reflect.get(value, key), seen)}`)
    .join(';');
}

/** Nothing but safe reports reached the console, and no secret is in any of them. */
function expectOnlySafeReports(): unknown[] {
  const output = calls.map((args) => dump(args)).join('\n');
  for (const secret of Object.values(SECRETS)) expect(output).not.toContain(secret);
  for (const args of calls) {
    expect(args).toHaveLength(2);
    expect(args[0]).toBe(REPORT_LABEL);
  }
  return calls.map((args) => args[1]);
}

describe('reportUnexpectedError', () => {
  it('reports an error without its message, cause, stack, name, or properties', () => {
    reportUnexpectedError('window-error', sensitiveError());

    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'window-error', kind: 'error' }]);
  });

  it.each([
    ['a string', EVERYTHING, 'string'],
    ['a number', Number(SECRETS.accountNumber), 'number'],
    ['a big integer', BigInt(SECRETS.accountNumber), 'bigint'],
    ['a boolean', false, 'boolean'],
    ['a symbol', Symbol(EVERYTHING), 'symbol'],
    ['a function', Object.assign(() => EVERYTHING, { token: SECRETS.accessToken }), 'function'],
    ['null', null, 'null'],
    ['undefined', undefined, 'undefined'],
    ['an object', { message: EVERYTHING, nested: { ...SECRETS } }, 'object'],
    ['an array', Object.values(SECRETS), 'object'],
    [
      'a look-alike API error',
      {
        name: SECRETS.personCode,
        status: 401,
        code: 'UNAUTHENTICATED',
        requestId: REQUEST_ID,
        toString: (): string => EVERYTHING,
      },
      'object',
    ],
    [
      'a name that is an object',
      { name: { toString: (): string => 'Error', secret: EVERYTHING } },
      'object',
    ],
  ])('reports only the type of %s', (_label, thrown, kind) => {
    reportUnexpectedError('unhandled-rejection', thrown);

    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'unhandled-rejection', kind }]);
  });

  it('keeps the status, a listed code, and a well-formed request ID of an API error', () => {
    reportUnexpectedError(
      'query',
      new ApiError(409, 'INSUFFICIENT_BALANCE', EVERYTHING, REQUEST_ID),
    );

    expect(expectOnlySafeReports()).toStrictEqual([
      {
        source: 'query',
        kind: 'error',
        name: 'ApiError',
        status: 409,
        code: 'INSUFFICIENT_BALANCE',
        requestId: REQUEST_ID,
      },
    ]);
  });

  it.each([
    SECRETS.accountNumber,
    SECRETS.iban,
    SECRETS.personCode,
    SECRETS.accessToken,
    SECRETS.email,
    'req_123',
    `req_${SECRETS.accountNumber}`,
    `${REQUEST_ID} ${SECRETS.password}`,
    `${REQUEST_ID}\n${SECRETS.password}`,
    `INTERNAL_ERROR ${SECRETS.password}`,
    '',
  ])('drops an unlisted code and a malformed request ID: %j', (value) => {
    reportUnexpectedError('mutation', new ApiError(500, value, value, value));

    expect(calls).toStrictEqual([
      [REPORT_LABEL, { source: 'mutation', kind: 'error', name: 'ApiError', status: 500 }],
    ]);
  });

  it.each([Number(SECRETS.accountNumber), 99, 600, 200.5, Number.NaN, -1])(
    'drops the status %s',
    (status) => {
      reportUnexpectedError('query', new ApiError(status, 'NOPE', EVERYTHING));

      expect(calls).toStrictEqual([
        [REPORT_LABEL, { source: 'query', kind: 'error', name: 'ApiError' }],
      ]);
    },
  );

  it('rechecks properties that were replaced with objects after construction', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', 'x');
    for (const key of ['name', 'status', 'code', 'requestId']) {
      Object.defineProperty(error, key, { value: { secret: EVERYTHING } });
    }

    reportUnexpectedError('query', error);

    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'query', kind: 'error' }]);
  });

  it('reads each property once', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', 'x');
    let reads = 0;
    Object.defineProperty(error, 'code', {
      get: () => (reads++ === 0 ? 'INTERNAL_ERROR' : SECRETS.password),
    });

    reportUnexpectedError('query', error);

    expect(reads).toBe(1);
    expectOnlySafeReports();
  });

  it('survives getters that throw', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', 'x');
    for (const key of ['name', 'message', 'stack', 'cause', 'status', 'code', 'requestId']) {
      Object.defineProperty(error, key, {
        get: () => {
          throw new Error(EVERYTHING);
        },
      });
    }

    expect(() => {
      reportUnexpectedError('query', error);
    }).not.toThrow();
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'query', kind: 'error' }]);
  });

  it('survives a hostile Proxy and a revoked Proxy', () => {
    const fail = (): never => {
      throw new Error(EVERYTHING);
    };
    const hostile: unknown = new Proxy(sensitiveError(), {
      get: fail,
      has: fail,
      getPrototypeOf: fail,
      ownKeys: fail,
    });
    const revocable = Proxy.revocable({ secret: EVERYTHING }, {});
    revocable.revoke();

    expect(() => {
      reportUnexpectedError('window-error', hostile);
      reportUnexpectedError('window-error', revocable.proxy);
    }).not.toThrow();
    expect(calls).toStrictEqual([
      [REPORT_LABEL, { source: 'window-error', kind: 'object' }],
      [REPORT_LABEL, { source: 'window-error', kind: 'object' }],
    ]);
  });

  it('never throws, even when the console does', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {
      throw new Error('console is broken');
    });

    expect(() => {
      reportUnexpectedError('window-error', sensitiveError());
    }).not.toThrow();
  });
});

describe('errors from the API client', () => {
  it('report neither the server response nor the request', async () => {
    const respond = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: SECRETS.iban, message: EVERYTHING, requestId: SECRETS.accountNumber },
          }),
          { status: 400 },
        ),
      );
    const failure: unknown = await createApiClient('', respond)
      .request('/probe', { schema: z.unknown(), method: 'POST', body: { ...SECRETS } })
      .catch((error: unknown) => error);

    reportUnexpectedError('mutation', failure);

    expect(expectOnlySafeReports()).toStrictEqual([
      { source: 'mutation', kind: 'error', name: 'ApiError', status: 400 },
    ]);
  });
});

describe('query client', () => {
  it('reports failed queries and mutations without keys, variables, or messages', async () => {
    const client = createQueryClient();
    const failing = () => Promise.reject(sensitiveError());

    await expect(
      client.query({ queryKey: [EVERYTHING], queryFn: failing, retry: false }),
    ).rejects.toThrow();
    await expect(
      client
        .getMutationCache()
        .build(client, { mutationFn: failing })
        .execute({ ...SECRETS }),
    ).rejects.toThrow();

    expect(expectOnlySafeReports()).toStrictEqual([
      { source: 'query', kind: 'error' },
      { source: 'mutation', kind: 'error' },
    ]);
    client.clear();
  });
});

describe('form and dialog handlers', () => {
  function Harness({
    onSubmit,
    onSuccess,
  }: {
    onSubmit: () => Promise<undefined>;
    onSuccess?: () => void;
  }) {
    const form = useZodForm(z.object({ secret: z.string() }), {
      defaultValues: { secret: SECRETS.password },
    });
    const submission = useFormSubmission({ form, onSubmit, onSuccess });
    return (
      <Form submission={submission} aria-label="Probe">
        <TextField name="secret" label="Value" />
        <FormSubmitButton>Save</FormSubmitButton>
      </Form>
    );
  }

  it('report a rejected submission safely', async () => {
    render(<Harness onSubmit={() => Promise.reject(sensitiveError())} />);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Check the current record');
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'form-submission', kind: 'error' }]);
  });

  it('report a failing success callback safely', async () => {
    render(
      <Harness
        onSubmit={() => Promise.resolve(undefined)}
        onSuccess={() => {
          throw sensitiveError();
        }}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(calls).toHaveLength(1);
    });
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'form-submission', kind: 'error' }]);
  });

  function renderConfirm(onConfirm: () => Promise<undefined>, onSuccess?: () => void) {
    const dialog = (
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Probe"
        confirmLabel="Confirm probe"
        onConfirm={onConfirm}
        onSuccess={onSuccess}
      >
        <p>Consequences.</p>
      </ConfirmDialog>
    );
    render(<RouterProvider router={createMemoryRouter([{ path: '/', element: dialog }])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm probe' }));
  }

  it('report a rejected confirmation safely', async () => {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    renderConfirm(() => Promise.reject(sensitiveError()));

    expect(await screen.findByRole('alert')).toHaveTextContent('Check the current record');
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'confirm-dialog', kind: 'error' }]);
  });

  it('report a failing confirmation callback safely', async () => {
    renderConfirm(
      () => Promise.resolve(undefined),
      () => {
        throw sensitiveError();
      },
    );

    await waitFor(() => {
      expect(calls).toHaveLength(1);
    });
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'confirm-dialog', kind: 'error' }]);
  });
});

describe('root, route, and window handlers', () => {
  let root: Root | undefined;
  let uninstall: (() => void) | undefined;

  beforeEach(() => {
    // React hands errors to the root handlers only outside `act`.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    await act(() => {
      root?.unmount();
      return Promise.resolve();
    });
    uninstall?.();
    root = undefined;
    uninstall = undefined;
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  function mount(element: ReactElement) {
    const container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container, rootErrorHandlers);
    root.render(<StrictMode>{element}</StrictMode>);
  }

  const Broken = (): never => {
    throw sensitiveError();
  };

  it('report an uncaught render error safely', async () => {
    mount(<Broken />);

    await waitFor(() => {
      expect(calls.length).toBeGreaterThan(0);
    });
    expect(expectOnlySafeReports()).toContainEqual({ source: 'react-uncaught', kind: 'error' });
  });

  it.each<[string, RouteObject]>([
    ['render', { path: '/', element: <Broken />, errorElement: <RouteErrorPage /> }],
    [
      'loader',
      {
        path: '/',
        loader: () => {
          throw sensitiveError();
        },
        element: <p>Never shown</p>,
        errorElement: <RouteErrorPage />,
        hydrateFallbackElement: <p>Loading</p>,
      },
    ],
    [
      'lazy route',
      {
        path: '/',
        lazy: () => Promise.reject(sensitiveError()),
        errorElement: <RouteErrorPage />,
        hydrateFallbackElement: <p>Loading</p>,
      },
    ],
  ])('report a route %s error safely and show the error page', async (_label, route) => {
    const router = createMemoryRouter([route]);
    mount(<RouterProvider router={router} onError={reportRouteError} />);

    await waitFor(() => {
      expect(document.body).toHaveTextContent('Something went wrong');
      expect(calls.length).toBeGreaterThan(0);
    });
    expect(expectOnlySafeReports()).toContainEqual({ source: 'route', kind: 'error' });
    for (const secret of Object.values(SECRETS)) {
      expect(document.body).not.toHaveTextContent(secret);
    }
  });

  it('report an error thrown by an event listener and cancel the browser event', () => {
    uninstall = installGlobalErrorReporting(window);
    const seen: boolean[] = [];
    const observe = (event: Event) => seen.push(event.defaultPrevented);
    window.addEventListener('error', observe);
    const target = document.createElement('button');
    target.addEventListener('click', () => {
      throw sensitiveError();
    });

    target.click();
    window.removeEventListener('error', observe);

    expect(seen).toStrictEqual([true]);
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'window-error', kind: 'error' }]);
  });

  it('use the error of a window event, not its message or file name', () => {
    uninstall = installGlobalErrorReporting(window);
    const event = new ErrorEvent('error', {
      cancelable: true,
      message: EVERYTHING,
      filename: `/?token=${SECRETS.accessToken}`,
      error: EVERYTHING,
    });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(expectOnlySafeReports()).toStrictEqual([{ source: 'window-error', kind: 'string' }]);
  });

  it('report an unhandled rejection safely and stop when removed', () => {
    const remove = installGlobalErrorReporting(window);
    const rejection = () =>
      Object.assign(new Event('unhandledrejection', { cancelable: true }), {
        reason: sensitiveError(),
      });
    const first = rejection();

    window.dispatchEvent(first);
    remove();
    const second = rejection();
    window.dispatchEvent(second);

    expect(first.defaultPrevented).toBe(true);
    expect(second.defaultPrevented).toBe(false);
    expect(expectOnlySafeReports()).toStrictEqual([
      { source: 'unhandled-rejection', kind: 'error' },
    ]);
  });
});

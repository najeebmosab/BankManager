/**
 * Shared steps of the end-to-end tests: the real client, the development proxy, the
 * real API, the isolated test database, and the file mail outbox. All data is synthetic
 * and every password is generated for the run.
 *
 * Passwords, tokens, and cookies are never put into an assertion or a message: a
 * failing step reports what it was doing, not the value it used.
 */
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  type Response,
} from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const REPOSITORY = path.resolve(import.meta.dirname, '../../..');
/** The folder of these tests only (playwright.config.ts). Nothing else is read. */
const OUTBOX = path.join(REPOSITORY, '.local', 'mail-outbox', 'e2e');

export const REFRESH_COOKIE = 'bm_refresh';
export const SIGN_IN_FAILED =
  'The email or password is not correct, or this account cannot sign in.';

export const ALL_SECTIONS = [
  'dashboard.view',
  'customers.view',
  'accounts.view',
  'transactions.view',
  'employees.view',
  'roles.view',
  'reports.view',
  'auditLogs.view',
  'settings.manage',
] as const;

/** One command of `server/src/tests/e2e/data-tool.ts`; it guards the test database. */
export function data(command: { command: string; [field: string]: unknown }): unknown {
  try {
    const output = execFileSync(
      process.execPath,
      ['--import', 'tsx', 'src/tests/e2e/data-tool.ts'],
      {
        cwd: path.join(REPOSITORY, 'server'),
        input: JSON.stringify(command),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 60_000,
      },
    );
    return JSON.parse(output) as unknown;
  } catch (error) {
    const reported =
      typeof error === 'object' && error !== null && 'stderr' in error ? String(error.stderr) : '';
    // The cause holds the command and its input, so it is deliberately not attached.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(`The data command "${command.command}" failed. ${reported.trim()}`);
  }
}

export const syntheticPassword = () => `Synthetic ${randomBytes(18).toString('base64url')}`;
export const syntheticEmail = () => `e2e-${randomBytes(6).toString('hex')}@e2e.example.test`;

const createdEmails = new Set<string>();

export interface Person {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface PersonOptions {
  state?: 'active' | 'inactive' | 'pending';
  permissions?: readonly string[];
  firstName?: string;
  /** Holds the protected System Administrator role (Stage 05). */
  protectedRole?: boolean;
}

export function createPerson({
  state = 'active',
  permissions = ALL_SECTIONS,
  firstName = 'Noor',
  protectedRole = false,
}: PersonOptions = {}): Person {
  const person = {
    email: syntheticEmail(),
    password: syntheticPassword(),
    firstName,
    lastName: 'Haddad',
  };
  createdEmails.add(person.email);
  data({ command: 'employee', ...person, state, permissions, protectedRole });
  return person;
}

/** An address that no employee has. */
export function unknownEmail(): string {
  const email = syntheticEmail();
  createdEmails.add(email);
  return email;
}

/* Browser steps. */

export const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();

export const accountMenu = (page: Page) => page.locator('button[aria-label$="account menu"]');

/** Waits for the path and query; the fragment, which may hold a token, is left out. */
export const atPath = (page: Page, expected: string) =>
  expect
    .poll(() => {
      const url = new URL(page.url());
      return `${url.pathname}${url.search}`;
    })
    .toBe(expected);

/** `fill` without the value in the failure message. */
export async function fillSecret(field: Locator, value: string): Promise<void> {
  await expect(field).toBeEditable();
  try {
    await field.fill(value, { timeout: 10_000 });
  } catch {
    throw new Error('A secret field could not be filled.');
  }
}

/** Fills and sends the sign-in form that is on screen. */
export async function submitSignIn(
  page: Page,
  person: Pick<Person, 'email' | 'password'>,
  { rememberMe = false } = {},
): Promise<Response> {
  await page.getByLabel('Email', { exact: true }).fill(person.email);
  await fillSecret(page.getByLabel('Password', { exact: true }), person.password);
  await page.getByLabel('Remember Me').setChecked(rememberMe);
  const answered = page.waitForResponse((response) => isApi(response.url(), '/auth/login'));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  return answered;
}

export async function signIn(
  page: Page,
  person: Person,
  options: { rememberMe?: boolean; at?: string } = {},
): Promise<void> {
  await page.goto(options.at ?? '/login');
  await heading(page, 'Sign in');
  const response = await submitSignIn(page, person, options);
  expect(response.status()).toBe(200);
  await expect(accountMenu(page)).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await accountMenu(page).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('status')).toHaveText('You are signed out');
}

export const isApi = (url: string, route: string) => new URL(url).pathname === `/api/v1${route}`;

/** The status of every answer of one API route that any page of the context receives. */
export function statusesOf(context: BrowserContext, route: string): number[] {
  const statuses: number[] = [];
  context.on('response', (response) => {
    if (isApi(response.url(), route)) statuses.push(response.status());
  });
  return statuses;
}

/** Every address the page shows from now on, one entry per change. */
export function addressesOf(page: Page): string[] {
  const addresses: string[] = [];
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return;
    const address = new URL(frame.url()).pathname;
    if (addresses.at(-1) !== address) addresses.push(address);
  });
  return addresses;
}

export const refreshCookies = async (context: BrowserContext) =>
  (await context.cookies()).filter((cookie) => cookie.name === REFRESH_COOKIE);

/** Only the number and the name: a cookie object in a failure would print its value. */
export const cookieCount = async (context: BrowserContext) =>
  (await refreshCookies(context)).length;

/* Direct calls through the development proxy, as a second device would make them. */

export const cookieRouteHeaders = (origin: string) => ({
  Origin: origin,
  'X-BankManager-CSRF': '1',
});

/** A call whose failure message cannot repeat its headers or body. */
export async function apiCall(
  request: APIRequestContext,
  method: 'get' | 'post' | 'patch',
  route: string,
  options: { headers?: Record<string, string>; data?: object } = {},
) {
  try {
    return await request[method](`/api/v1${route}`, options);
  } catch {
    throw new Error(`The request to ${route} failed.`);
  }
}

/* The mail outbox. */

export interface Mail {
  file: string;
  to: string;
  purpose: string;
  link: string;
}

function readMail(file: string): Mail | null {
  const value: unknown = JSON.parse(readFileSync(path.join(OUTBOX, file), 'utf8'));
  if (typeof value !== 'object' || value === null) return null;
  if (!('to' in value) || !('purpose' in value) || !('link' in value)) return null;
  const { to, purpose, link } = value;
  if (typeof to !== 'string' || typeof purpose !== 'string' || typeof link !== 'string') {
    return null;
  }
  return { file, to, purpose, link };
}

/** The messages to one synthetic address, oldest first (the names start with a time). */
export function mailTo(email: string): Mail[] {
  if (!existsSync(OUTBOX)) return [];
  return readdirSync(OUTBOX)
    .filter((file) => file.endsWith('.json') && !file.startsWith('.'))
    .sort()
    .map(readMail)
    .filter((mail): mail is Mail => mail?.to === email);
}

/** Waits for the message number `count` to this address and returns it. */
export async function nextMail(email: string, count = 1): Promise<Mail> {
  await expect.poll(() => mailTo(email).length, { timeout: 20_000 }).toBe(count);
  const mail = mailTo(email)[count - 1];
  if (!mail) throw new Error('The message is missing.');
  return mail;
}

/** Opens a mailed link without ever naming it in a failure. */
export async function openLink(page: Page, link: string): Promise<void> {
  try {
    await page.goto(link);
  } catch {
    throw new Error('The mailed link could not be opened.');
  }
}

/** Removes the messages that these tests caused, and nothing else. */
export function removeOwnMail(): void {
  for (const email of createdEmails) {
    for (const mail of mailTo(email)) rmSync(path.join(OUTBOX, mail.file), { force: true });
  }
}

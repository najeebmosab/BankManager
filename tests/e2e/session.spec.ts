/** The session against the real API through the development proxy (S4-1). */
import { expect, test } from '@playwright/test';

test('a visitor is refused by the real API through the proxy and sent to sign-in', async ({
  page,
  baseURL,
}) => {
  const refreshed = page.waitForResponse((response) =>
    response.url().endsWith('/api/v1/auth/refresh'),
  );

  await page.goto('/customers');
  const response = await refreshed;

  // Same origin, so the browser's own Origin reached the server's CSRF check: it
  // answered about the missing session, not CSRF_REJECTED.
  expect(new URL(response.url()).origin).toBe(baseURL);
  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({
    success: false,
    error: { code: 'UNAUTHENTICATED' },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await expect(page).toHaveURL(`${baseURL ?? ''}/login`);
});

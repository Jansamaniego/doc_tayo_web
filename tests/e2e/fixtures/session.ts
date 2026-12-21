import type { APIRequestContext, Browser, BrowserContext, Page } from '@playwright/test';

import { expect, HOME_GREETING, watchCsp } from './test.ts';

const API = `${process.env.E2E_API_ORIGIN ?? 'http://localhost:3000'}/api/v1`;

// Every full page load restores the session with `POST /auth/refresh`, which the API limits to 30 a
// minute per address: a spec that loads many pages paces them, and stays under that with room to spare.
const LOADS_PER_MINUTE = 20;
const loads: number[] = [];
async function paced(): Promise<void> {
  const now = Date.now();
  while (loads.length > 0 && now - (loads[0] ?? now) > 60_000) loads.shift();
  const oldest = loads[0];
  if (loads.length >= LOADS_PER_MINUTE && oldest !== undefined) {
    await new Promise((resolve) => setTimeout(resolve, oldest + 60_000 - now + 250));
  }
  loads.push(Date.now());
}

/** `page.goto`, paced under the API's limit on session restores. */
export async function go(page: Page, path: string): Promise<void> {
  await paced();
  await page.goto(path);
}

/** `page.reload`, paced under the API's limit on session restores. */
export async function reload(page: Page): Promise<void> {
  await paced();
  await page.reload();
}

/**
 * A new browser window signed in through the login page. Each account signs in once per run: the API
 * allows 5 sign-ins an account in 15 minutes.
 */
export async function signedInPage({
  browser,
  baseURL,
  account,
  width = 1280,
}: {
  browser: Browser;
  baseURL: string | undefined;
  account: { email: string; password: string };
  width?: number;
}): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext(baseURL ? { baseURL } : {});
  const page = await context.newPage();
  await watchCsp(page);
  await page.setViewportSize({ width, height: 800 });
  await go(page, '/login');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: HOME_GREETING })).toBeVisible();
  return { context, page };
}

/** The API answer for a signed-in account's own calls, for checks that no screen can make. */
export async function apiAs({
  request,
  account,
}: {
  request: APIRequestContext;
  account: { email: string; password: string };
}) {
  const login = await request.post(`${API}/auth/login`, { data: account });
  expect(login.ok(), `signing in ${account.email}`).toBe(true);
  const { data } = (await login.json()) as {
    data: { accessToken: string; activeTenantId: string | null };
  };
  const headers = {
    Authorization: `Bearer ${data.accessToken}`,
    ...(data.activeTenantId && { 'X-Expected-Tenant-Id': data.activeTenantId }),
  };
  return {
    get: (path: string) => request.get(`${API}${path}`, { headers }),
  };
}

/** Fails when the page scrolls sideways, once its layout has settled after a change of window size. */
export async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      { message: `${where}: pixels wider than the window` },
    )
    .toBeLessThanOrEqual(0);
}

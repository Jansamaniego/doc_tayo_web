import type { BrowserContext, Page } from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import {
  expect,
  expectNoAxeViolations,
  expectNoCspViolations,
  test,
  watchCsp,
} from './fixtures/test.ts';

// Clinic operations against the real API (plans/13-operations.md, M33). Read-only: it uses the seed of
// `npm run db:seed:dev`. Each account signs in once per run (the API allows 5 per 15 minutes). The audit
// log, the access history and the export are added with 13.3 to 13.5.
test.describe.configure({ mode: 'serial' });

const contexts: BrowserContext[] = [];
let owner: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext(baseURL ? { baseURL } : {});
  contexts.push(context);
  owner = await context.newPage();
  await watchCsp(owner);
  await owner.goto('/login');
  await owner.getByLabel('Email').fill(accounts.owner.email);
  await owner.getByLabel('Password').fill(accounts.owner.password);
  await owner.getByRole('button', { name: 'Sign in' }).click();
  await expect(owner.getByRole('heading', { level: 1, name: /Welcome/ })).toBeVisible();
});
test.afterEach(async () => {
  await expectNoCspViolations(owner);
});
test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

const total = (name: string) => owner.locator('dt', { hasText: name }).locator('+ dd').first();

test('the owner reads the three reports, and a reload keeps the one on screen', async () => {
  await owner
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Reports' })
    .click();
  await expect(owner.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  // The seed's appointments are around today: the whole year holds them.
  await owner.getByRole('combobox', { name: 'Period' }).selectOption('thisYear');
  await expect(total('Total')).not.toHaveText('0');
  await owner.getByRole('combobox', { name: 'Group by' }).selectOption('practitioner');
  await expect(owner.getByRole('table', { name: 'Appointments' })).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole('combobox', { name: 'Group by' })).toHaveValue('practitioner');
  await expect(owner.getByRole('table', { name: 'Appointments' })).toBeVisible();

  const downloading = owner.waitForEvent('download');
  await owner.getByRole('button', { name: 'Download CSV' }).click();
  expect((await downloading).suggestedFilename()).toMatch(/^appointments-.*\.csv$/);

  const tabs = owner.getByRole('navigation', { name: 'Report types' });
  await tabs.getByRole('link', { name: 'Consultations' }).click();
  await expect(total('Prescriptions issued')).toBeVisible();
  await tabs.getByRole('link', { name: 'Patients' }).click();
  await expect(total('Active at the end of the period')).not.toHaveText('0');
});

// One page load per width, then clicks: the API limits page loads (30 refreshes a minute per address).
for (const width of [1280, 360]) {
  test(`the reports have no accessibility violations or sideways scrolling at ${String(width)} px`, async () => {
    await owner.setViewportSize({ width, height: 800 });
    await owner.goto('/reports/appointments');
    for (const name of ['Appointments', 'Consultations', 'Patients']) {
      await owner
        .getByRole('navigation', { name: 'Report types' })
        .getByRole('link', { name })
        .click();
      await expect(owner.getByRole('button', { name: 'Download CSV' })).toBeVisible();
      await expectNoAxeViolations(owner);
      const scrollsSideways = await owner.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(scrollsSideways, `${name} scrolls sideways at ${String(width)} px`).toBe(false);
    }
  });
}

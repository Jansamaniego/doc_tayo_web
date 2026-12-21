import type { BrowserContext, Page } from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import {
  expect,
  expectNoAxeViolations,
  expectNoCspViolations,
  HOME_GREETING,
  test,
  watchCsp,
} from './fixtures/test.ts';

// Clinic operations against the real API (plans/13-operations.md, M33). Read-only: it uses the seed of
// `npm run db:seed:dev`. Each account signs in once per run (the API allows 5 per 15 minutes). The audit
// log and the access history are here; the export is in clinic-settings.spec.ts, which creates a clinic.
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
  await expect(owner.getByRole('heading', { level: 1, name: HOME_GREETING })).toBeVisible();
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

test('the owner searches the audit log, and loads more', async () => {
  await owner.setViewportSize({ width: 1280, height: 800 });
  await owner
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Audit log' })
    .click();
  await expect(owner.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
  const entries = owner.getByRole('list', { name: 'Entries' });
  // The sign-in of this run is in the clinic's log.
  await expect(entries.getByRole('listitem').first()).toBeVisible();

  await owner.getByRole('button', { name: 'Actions: all' }).click();
  const dialog = owner.getByRole('dialog', { name: 'Choose actions' });
  await dialog.getByRole('checkbox').first().click();
  await expectNoAxeViolations(owner);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(owner.getByRole('button', { name: 'Actions: 1 chosen' })).toBeVisible();
  await owner.getByRole('button', { name: 'Actions: 1 chosen' }).click();
  await dialog.getByRole('button', { name: 'Clear' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();

  // Each search is an entry of its own, so enough of them make a second page (50 a page).
  const showing = owner.getByText(/^Showing \d+ entr/);
  const apply = owner.getByRole('button', { name: 'Apply' });
  const loadMore = owner.getByRole('button', { name: 'Load more' });
  for (let tries = 0; tries < 60 && !(await loadMore.isVisible()); tries += 1) {
    await apply.click();
    await expect(showing).toBeVisible();
  }
  await loadMore.click();
  await expect(showing).not.toHaveText('Showing 50 entries');
});

for (const width of [1280, 360]) {
  test(`the audit log has no accessibility violations or sideways scrolling at ${String(width)} px`, async () => {
    await owner.setViewportSize({ width, height: 800 });
    await expect(owner.getByRole('list', { name: 'Entries' })).toBeVisible();
    await expectNoAxeViolations(owner);
    const scrollsSideways = await owner.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(scrollsSideways).toBe(false);
  });
}

test("the owner asks for a patient's access history", async () => {
  await owner.setViewportSize({ width: 360, height: 800 });
  await owner.goto('/patients');
  await owner.getByRole('list', { name: 'Patients' }).getByRole('link').first().click();
  const history = owner.getByRole('region', { name: 'Access history' });
  await history.getByRole('button', { name: 'Show access history' }).click();
  // The seed registered the patient.
  await expect(history.getByRole('listitem').first()).toBeVisible();
  await expect(history).toContainText('registered a patient');
  await expectNoAxeViolations(owner);
  const scrollsSideways = await owner.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(scrollsSideways).toBe(false);
});

for (const [who, account] of [
  ['reception', accounts.receptionist],
  ['the doctor', accounts.doctor],
] as const) {
  test(`${who} has no Reports or Audit log, and "no access" for a typed address`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext(baseURL ? { baseURL } : {});
    contexts.push(context);
    const page = await context.newPage();
    await watchCsp(page);
    await page.goto('/login');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { level: 1, name: HOME_GREETING })).toBeVisible();
    const menu = page.getByRole('navigation', { name: 'Main' });
    await expect(menu.getByRole('link', { name: 'Reports' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'Audit log' })).toHaveCount(0);
    await page.goto('/audit-log');
    await expect(
      page.getByRole('heading', { name: "You don't have access to this page" }),
    ).toBeVisible();
    await expectNoCspViolations(page);
  });
}

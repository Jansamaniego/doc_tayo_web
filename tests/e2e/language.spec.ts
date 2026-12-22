import { accounts } from './fixtures/accounts.ts';
import { go, reload } from './fixtures/session.ts';
import {
  expect,
  expectNoAxeViolations,
  expectNoCspViolations,
  test,
  watchCsp,
} from './fixtures/test.ts';
import { RELEASED_LOCALES } from '../../src/i18n/locale.ts';

// While Filipino is released (plans/16-filipino.md 16.4; withdrawn for now, so this skips): a smoke pass in Filipino against the real API on
// each desktop browser. Choosing it on the sign-in page, signing in, Home, the day list and its date
// picker, a patient, a form error, and back to English from the user menu. The nurse signs in once per
// browser (the API allows 5 sign-ins an account in 15 minutes; one other spec signs her in).

const MONTH =
  /^(Enero|Pebrero|Marso|Abril|Mayo|Hunyo|Hulyo|Agosto|Setyembre|Oktubre|Nobyembre|Disyembre) \d{4}$/;

test('works in Filipino from the sign-in page to the user menu, and switches back', async ({
  browser,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'the three desktop browsers cover it');
  test.skip(!RELEASED_LOCALES.includes('fil'), 'Filipino is not released (plans/16-filipino.md)');
  const context = await browser.newContext(baseURL ? { baseURL } : {});
  const page = await context.newPage();
  await watchCsp(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await go(page, '/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByLabel('Language · Wika').selectOption('fil');
  await expect(page.getByRole('button', { name: 'Mag-sign in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
  await expectNoAxeViolations(page);

  await page.getByLabel('Email').fill(accounts.nurse.email);
  await page.getByLabel('Password').fill(accounts.nurse.password);
  await page.getByRole('button', { name: 'Mag-sign in' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /^(Magandang (umaga|hapon|gabi)|Kumusta), / }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await go(page, '/appointments');
  await expect(page.getByRole('heading', { level: 1, name: 'Mga appointment' })).toBeVisible();
  await page.getByRole('button', { name: 'Pumili sa kalendaryo' }).click();
  const calendar = page.getByRole('dialog', { name: 'Pumili ng petsa' });
  await expect(calendar.getByRole('grid')).toHaveAccessibleName(MONTH);
  await expect(calendar.getByRole('button', { name: 'Susunod na buwan' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();

  await go(page, '/patients');
  await expect(page.getByRole('heading', { level: 1, name: 'Mga pasyente' })).toBeVisible();
  await page.getByRole('row').nth(1).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/patients\/[^/]+$/);
  // The birth date with the age in Filipino ("Hul 7, 1948 (78 taon)"), or "not recorded".
  await expect(page.getByRole('region', { name: 'Buod ng pasyente' })).toContainText(
    /\(\d+ (taon|buwan)\)|Hindi naitala/,
  );
  await expectNoAxeViolations(page);

  await go(page, '/account');
  const name = page.getByRole('region', { name: 'Ang iyong pangalan' });
  await name.getByLabel('Pangalan').fill('');
  await name.getByRole('button', { name: 'I-save ang pangalan' }).click();
  await expect(page.getByText('Ilagay ang iyong pangalan.').first()).toBeVisible();
  await expectNoAxeViolations(page);

  // Back to English from the user menu: the page changes at once, the typed input stays, and a reload
  // keeps the choice (it is stored on this device).
  await page.getByRole('button', { name: /Nina Nurse/ }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'My account' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('region', { name: 'Your name' }).getByLabel('Name', { exact: true }),
  ).toHaveValue('');
  await reload(page);
  await expect(page.getByRole('heading', { level: 1, name: 'My account' })).toBeVisible();

  await expectNoCspViolations(page);
  await context.close();
});

import { request as playwrightRequest, type Page } from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import { printDocument, type PaperSize } from './fixtures/prescription-document.ts';
import { apiAs, expectNoSidewaysScroll, go, signedInPage } from './fixtures/session.ts';
import { expect, expectNoAxeViolations, expectNoCspViolations, test } from './fixtures/test.ts';

// The printed prescription is one page (plans/10-prescription-print.md). This prints the print view to
// PDF in Chromium and counts the pages and their size. Read-only against the real API: it opens the
// prescriptions the backend's `npm run db:seed:dev` made at Sunrise Clinic (Angela Reyes's `RX-000001`,
// Lourdes Navarro's draft) and, to try many sizes, answers the one print request with a made-up
// document, so nothing is written. The seed must have run today.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
// eslint-disable-next-line no-empty-pattern -- Playwright needs the destructured first argument
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'PDF printing is Chromium only');
});

/** Paper sizes in PDF points (1/72 in), as Chromium writes them. */
const PAPER_POINTS: Record<PaperSize, [number, number]> = {
  half_letter: [396, 612],
  a5: [420, 595],
  letter: [612, 792],
  a4: [595, 842],
};
const PRINT_PATH = '**/api/v1/encounters/*/prescription/print';
const MADE_UP_ID = '00000000-0000-4000-8000-000000000001';
// The footer is tallest with the QR of a share link, so the one-page rule is checked with it.
const LINK = `https://app.doctayo.example/rx/${'A1b2C3d4'.repeat(5)}xyz`;

/** Prints the page as the browser's print dialog would: the page counts and their sizes. */
async function printed(page: Page): Promise<{ count: number; sizes: [number, number][] }> {
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  const text = pdf.toString('latin1');
  const count = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  const sizes = [...text.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map(
    (match): [number, number] => [Math.round(Number(match[1])), Math.round(Number(match[2]))],
  );
  return { count, sizes };
}

function expectPaper({ sizes }: { sizes: [number, number][] }, paper: PaperSize): void {
  const [width, height] = PAPER_POINTS[paper];
  for (const [w, h] of sizes) {
    expect(Math.abs(w - width), `page width ${String(w)} for ${paper}`).toBeLessThanOrEqual(2);
    expect(Math.abs(h - height), `page height ${String(h)} for ${paper}`).toBeLessThanOrEqual(2);
  }
}

let seeded: { signed: string; draft: string };

test('the seed has a signed and an unsigned consultation with a prescription', async () => {
  const request = await playwrightRequest.newContext();
  const doctor = await apiAs({ request, account: accounts.doctor });
  const newest = async (status: string) => {
    const answer = await doctor.get(`/encounters?status=${status}&pageSize=20`);
    expect(answer.ok()).toBe(true);
    const rows = ((await answer.json()) as { data: { id: string }[] }).data;
    for (const { id } of rows) {
      const print = await doctor.get(`/encounters/${id}/prescription/print`);
      if (print.ok()) return id;
    }
    throw new Error(`no ${status} consultation with a prescription (has the seed run today?)`);
  };
  seeded = { signed: await newest('finalized'), draft: await newest('draft') };
  await request.dispose();
});

test('the seeded prescriptions print on one page each, of the paper they ask for', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await signedInPage({ browser, baseURL, account: accounts.doctor });
  for (const [name, id] of [
    ['the signed one', seeded.signed],
    ['the draft', seeded.draft],
  ] as const) {
    await go(page, `/consultations/${id}/prescription`);
    await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
    await expect(page.getByText(/^Prints on 1 page of /)).toBeVisible();
    const paper = await page.evaluate(() => {
      const text = document.body.innerText;
      return text.includes('half letter')
        ? 'half_letter'
        : text.includes('A5')
          ? 'a5'
          : text.includes('A4')
            ? 'a4'
            : 'letter';
    });
    const result = await printed(page);
    expect(result.count, `${name}: pages`).toBe(1);
    expectPaper(result, paper);
  }
  // Only the sheet is on paper: nothing of the app around it.
  await go(page, `/consultations/${seeded.draft}/prescription`);
  await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Prescription' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
  await expect(page.getByText('DRAFT – not a valid prescription').first()).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await expectNoAxeViolations(page);
  await expectNoCspViolations(page);
  await context.close();
});

test('a made-up prescription of 1, 4 or 6 medicines is one page on every paper, 20 are several', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await signedInPage({ browser, baseURL, account: accounts.doctor });
  let medicines = 1;
  let paperSize: PaperSize = 'half_letter';
  await page.route(PRINT_PATH, (route) =>
    route.fulfill({
      json: { data: printDocument({ medicines, paperSize, verificationUrl: LINK }) },
      headers: { 'cache-control': 'no-store' },
    }),
  );
  for (const paper of ['half_letter', 'a5', 'letter', 'a4'] as const) {
    for (const count of [1, 4, 6]) {
      medicines = count;
      paperSize = paper;
      await go(page, `/consultations/${MADE_UP_ID}/prescription`);
      await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
      await expect(page.getByText(/^Prints on 1 page of /)).toBeVisible();
      await expect(
        page
          .getByRole('region', { name: 'Prescription sheet' })
          .getByRole('img', { name: 'QR code to verify this prescription' }),
      ).toBeVisible();
      const result = await printed(page);
      expect(result.count, `${String(count)} medicines on ${paper}`).toBe(1);
      expectPaper(result, paper);
    }
  }
  // Too many for one half letter page: more pages, each complete and numbered, nothing cut off.
  medicines = 20;
  paperSize = 'half_letter';
  await go(page, `/consultations/${MADE_UP_ID}/prescription`);
  await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
  const result = await printed(page);
  expect(result.count).toBeGreaterThan(1);
  expectPaper(result, 'half_letter');
  const pages = page.getByRole('group', { name: /^Page \d+ of \d+$/ });
  await expect(pages).toHaveCount(result.count);
  await expect(page.getByText(`Prints on ${String(result.count)} pages of `)).toBeVisible();
  for (let index = 0; index < result.count; index += 1) {
    const one = pages.nth(index);
    await expect(one).toHaveAccessibleName(`Page ${String(index + 1)} of ${String(result.count)}`);
    await expect(one.getByText('RX-000321')).toBeVisible();
    await expect(one.getByText('PRC No. 0123456')).toBeVisible();
  }
  // Nothing is cut off: no page holds more than its box.
  const overflowing = await pages.evaluateAll(
    (boxes) => boxes.filter((box) => box.scrollHeight > box.clientHeight).length,
  );
  expect(overflowing, 'pages with content past the page').toBe(0);
  // Every medicine is on exactly one page. (The hidden pages the browser measures on are left out.)
  const sheet = page.getByRole('region', { name: 'Prescription sheet' });
  for (let number = 1; number <= 20; number += 1) {
    await expect(sheet.getByText(`Medicine ${String(number)}`, { exact: true })).toHaveCount(1);
  }
  await expect(sheet.getByText('Continued on the next page')).toHaveCount(result.count - 1);
  await expectNoAxeViolations(page);
  await expectNoCspViolations(page);
  await context.close();
});

test('on a phone the pages scroll inside their box, never the whole page', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await signedInPage({
    browser,
    baseURL,
    account: accounts.doctor,
    width: 360,
  });
  await page.route(PRINT_PATH, (route) =>
    route.fulfill({ json: { data: printDocument({ medicines: 4, paperSize: 'half_letter' }) } }),
  );
  await go(page, `/consultations/${MADE_UP_ID}/prescription`);
  await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
  await expectNoSidewaysScroll(page, 'the print view at 360 px');
  await expectNoAxeViolations(page);
  await context.close();
});

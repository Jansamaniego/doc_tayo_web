import { readFile } from 'node:fs/promises';

import {
  request as playwrightRequest,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import { createEncounterClinic, type EncounterClinic } from './fixtures/encounter-clinic.ts';
import { emailText, findEmail } from './fixtures/mail.ts';
import { apiAs, expectNoSidewaysScroll, go, signedInPage } from './fixtures/session.ts';
import {
  expect,
  expectNoAxeViolations,
  expectNoCspViolations,
  test,
  watchCsp,
} from './fixtures/test.ts';

// Sharing a signed prescription against the real API (plans/10-prescription-sharing.md, M26). Sunrise is
// only read; every change is made in a clinic this spec creates. The API must run with
// MAIL_TRANSPORT=file and its CORS_ALLOWED_ORIGINS and APP_PUBLIC_URL set to the preview origin, and
// the seed must have run today. The share sheet cannot be tested here: headless browsers have none.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
// eslint-disable-next-line no-empty-pattern -- Playwright needs the destructured first argument
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'creates a clinic: one browser is enough');
});

const API = `${process.env.E2E_API_ORIGIN ?? 'http://localhost:3000'}/api/v1`;
const NOT_VALID = 'This link is not valid. Ask the clinic for a new one.';
const MEDICINE = 'Amoxicillin';

let clinic: EncounterClinic;
let doctor: Page;
let encounterId = '';
let link = '';
const contexts: BrowserContext[] = [];

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

const sendGroup = (page: Page) => page.getByRole('group', { name: 'Send to the patient' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 }).first();

/** A window with no session, as whoever is sent the link has. */
async function stranger(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext(baseURL ? { baseURL } : {});
  contexts.push(context);
  const page = await context.newPage();
  await watchCsp(page);
  return page;
}

async function expectPrescription(page: Page, number: string): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name: `Prescription ${number}` }),
  ).toBeVisible();
  await expect(page.getByText(/^Verified: issued by /)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Prescription sheet' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
}

/** Saves what the Download PDF button gives and checks it is a PDF with the prescription's name. */
async function downloadsPdf(page: Page, number: string): Promise<void> {
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe(`${number}.pdf`);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('%PDF');
}

test('Sunrise, read only: a signed prescription downloads; only who may read it can send it', async ({
  browser,
  baseURL,
}) => {
  const request = await playwrightRequest.newContext();
  const api = await apiAs({ request, account: accounts.doctor });
  const find = async (status: string, wanted: (number: string | null) => boolean) => {
    const list = await api.get(`/encounters?status=${status}&pageSize=50`);
    expect(list.ok()).toBe(true);
    for (const { id } of ((await list.json()) as { data: { id: string }[] }).data) {
      const print = await api.get(`/encounters/${id}/prescription/print`);
      if (!print.ok()) continue;
      const { data } = (await print.json()) as { data: { prescriptionNumber: string | null } };
      if (wanted(data.prescriptionNumber)) return id;
    }
    throw new Error(`no ${status} consultation with the prescription (has the seed run today?)`);
  };
  const signed = await find('finalized', (number) => number === 'RX-000001');
  const draft = await find('draft', (number) => number === null);
  // The seed's link is only read: never created or revoked here.
  const shared = await api.get(`/encounters/${signed}/prescription/share-link`);
  expect(shared.ok()).toBe(true);
  const seeded = ((await shared.json()) as { data: { url: string } }).data.url;

  const sunrise = await signedInPage({ browser, baseURL, account: accounts.doctor });
  contexts.push(sunrise.context);
  await go(sunrise.page, `/consultations/${signed}`);
  await expect(sendGroup(sunrise.page)).toBeVisible();
  await expectNoAxeViolations(sunrise.page);
  await downloadsPdf(sunrise.page, 'RX-000001');
  await go(sunrise.page, `/consultations/${draft}`);
  await expect(heading(sunrise.page)).toBeVisible();
  await expect(
    sunrise.page.getByRole('region', { name: 'Prescription', exact: true }),
  ).toBeVisible();
  await expect(sendGroup(sunrise.page)).toHaveCount(0);

  for (const account of [accounts.receptionist, accounts.owner]) {
    const them = await signedInPage({ browser, baseURL, account });
    contexts.push(them.context);
    await go(them.page, `/consultations/${signed}`);
    await expect(heading(them.page)).toBeVisible();
    await expect(them.page.getByText(/do(es)? ?n[o’']t have access|no access/i)).toBeVisible();
    await expect(sendGroup(them.page)).toHaveCount(0);
  }

  const anyone = await stranger(browser, baseURL);
  await go(anyone, new URL(seeded).pathname);
  await expectPrescription(anyone, 'RX-000001');
  await expectNoAxeViolations(anyone);
  await downloadsPdf(anyone, 'RX-000001');
  await anyone.setViewportSize({ width: 360, height: 800 });
  await expectNoAxeViolations(anyone);
  await expectNoSidewaysScroll(anyone, 'the public page at 360 px');
  await go(anyone, `/rx/${'x'.repeat(43)}`);
  await expect(anyone.getByText(NOT_VALID)).toBeVisible();
  await expectNoAxeViolations(anyone);
  await expectNoCspViolations(anyone);
  await request.dispose();
});

/** A request of the setup, which no test is about: it fails loudly and answers the `data`. */
async function send<Data>({
  request,
  token,
  method,
  path,
  body,
}: {
  request: APIRequestContext;
  token: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  path: string;
  body?: unknown;
}): Promise<Data> {
  const answer = await request.fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body !== undefined && { data: body }),
  });
  expect(answer.ok(), `${method} ${path}: ${String(answer.status())} ${await answer.text()}`).toBe(
    true,
  );
  return ((await answer.json()) as { data: Data }).data;
}

async function tokenFor(
  request: APIRequestContext,
  { email, password }: { email: string; password: string },
): Promise<string> {
  const answer = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(answer.ok(), `signing in ${email}`).toBe(true);
  return ((await answer.json()) as { data: { accessToken: string } }).data.accessToken;
}

test('a clinic is created with a signed prescription', async ({ browser, baseURL }) => {
  const request = await playwrightRequest.newContext();
  clinic = await createEncounterClinic(request);
  const patient = clinic.patients[0];
  const owner = await tokenFor(request, clinic.owner);
  const writer = await tokenFor(request, clinic.doctor);

  const me = await send<{ practitionerProfileId: string }>({
    request,
    token: writer,
    method: 'GET',
    path: '/me',
  });
  const profileId = me.practitionerProfileId;
  await send({
    request,
    token: owner,
    method: 'PATCH',
    path: `/practitioners/${profileId}`,
    body: { prcLicenseNumber: '0123456' },
  });
  // Signed by hand: no signature has to be stored.
  const template = await send<{ version: number }>({
    request,
    token: writer,
    method: 'GET',
    path: `/practitioners/${profileId}/prescription-template`,
  });
  await send({
    request,
    token: writer,
    method: 'PUT',
    path: `/practitioners/${profileId}/prescription-template`,
    body: {
      version: template.version,
      headerLines: [],
      showClinicHours: false,
      embedSignature: false,
      paperSize: 'half_letter',
    },
  });
  const encounter = await send<{ id: string; version: number }>({
    request,
    token: writer,
    method: 'POST',
    path: '/encounters',
    body: {
      patientId: patient?.id,
      branchId: clinic.branchId,
      practitionerMembershipId: clinic.doctor.membershipId,
      appointmentId: patient?.appointmentId,
    },
  });
  encounterId = encounter.id;
  await send({
    request,
    token: writer,
    method: 'PATCH',
    path: `/encounters/${encounterId}`,
    body: { version: encounter.version, assessment: 'Fever for two days.' },
  });
  await send({
    request,
    token: writer,
    method: 'PUT',
    path: `/encounters/${encounterId}/prescription`,
    body: { items: [{ genericName: MEDICINE, instructions: 'One capsule three times a day' }] },
  });
  const current = await send<{ version: number }>({
    request,
    token: writer,
    method: 'GET',
    path: `/encounters/${encounterId}`,
  });
  await send({
    request,
    token: writer,
    method: 'POST',
    path: `/encounters/${encounterId}/sign`,
    body: { version: current.version },
  });
  await request.dispose();

  const window = await signedInPage({ browser, baseURL, account: clinic.doctor });
  contexts.push(window.context);
  await window.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  doctor = window.page;
});

test('the prescription is emailed to the patient, with the PDF and no medicine name in the text', async () => {
  const to = clinic.patients[0]?.email ?? '';
  await go(doctor, `/consultations/${encounterId}`);
  await sendGroup(doctor).getByRole('button', { name: 'Email to patient' }).click();
  const dialog = doctor.getByRole('dialog', { name: 'Email prescription RX-000001' });
  await expect(dialog.getByLabel(/^To\b/)).toHaveValue(to);
  await expectNoAxeViolations(doctor);
  await dialog.getByRole('button', { name: 'Send email' }).click();
  await expect(doctor.getByText(`Sent to ${to}.`, { exact: true })).toBeVisible();

  const raw = await findEmail({ to });
  expect(raw).toMatch(/Content-Type: application\/pdf/i);
  expect(raw).toContain('RX-000001.pdf');
  expect(emailText(raw)).toContain('RX-000001');
  expect(emailText(raw)).not.toContain(MEDICINE);
  await expectNoCspViolations(doctor);
});

test('a link is created and opens signed out; the print page carries its QR', async ({
  browser,
  baseURL,
}) => {
  await go(doctor, `/consultations/${encounterId}`);
  await sendGroup(doctor).getByRole('button', { name: 'Share link' }).click();
  const dialog = doctor.getByRole('dialog', { name: 'Share link for RX-000001' });
  await dialog.getByRole('button', { name: 'Create and copy link' }).click();
  await expect(doctor.getByText('Link copied.', { exact: true })).toBeVisible();
  link = await dialog.getByRole('textbox', { name: 'Link' }).inputValue();
  expect(new URL(link).pathname).toMatch(/^\/rx\/[\w-]{20,}$/);
  expect(await doctor.evaluate(() => navigator.clipboard.readText())).toBe(link);
  expect(doctor.url()).not.toContain('/rx/');
  await expectNoAxeViolations(doctor);

  const anyone = await stranger(browser, baseURL);
  await go(anyone, new URL(link).pathname);
  await expectPrescription(anyone, 'RX-000001');
  await expect(anyone.getByText(MEDICINE).first()).toBeVisible();
  await expectNoCspViolations(anyone);

  await go(doctor, `/consultations/${encounterId}/prescription`);
  const sheet = doctor.getByRole('region', { name: 'Prescription sheet' });
  await expect(
    sheet.getByRole('img', { name: 'QR code to verify this prescription' }),
  ).toBeVisible();
  await expect(sheet.getByText(new URL(link).host)).toBeVisible();
  await expectNoCspViolations(doctor);
});

test('after Revoke the same link is not valid, and the printout has no QR', async ({
  browser,
  baseURL,
}) => {
  await go(doctor, `/consultations/${encounterId}`);
  await sendGroup(doctor).getByRole('button', { name: 'Share link' }).click();
  const dialog = doctor.getByRole('dialog', { name: 'Share link for RX-000001' });
  await dialog.getByRole('button', { name: 'Revoke link' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Revoke link' }).click();
  await expect(doctor.getByText('Link revoked.', { exact: true })).toBeVisible();

  const anyone = await stranger(browser, baseURL);
  await go(anyone, new URL(link).pathname);
  await expect(anyone.getByText(NOT_VALID)).toBeVisible();
  await expect(anyone.getByText(MEDICINE)).toHaveCount(0);

  await go(doctor, `/consultations/${encounterId}/prescription`);
  const sheet = doctor.getByRole('region', { name: 'Prescription sheet' });
  await expect(sheet.getByText('RX-000001')).toBeVisible();
  await expect(sheet.getByText('Scan to verify')).toHaveCount(0);
});

// `vite preview` sends only the CSP, so these are checked against the nginx image, when one is running:
// `docker compose up web-prod`, then E2E_NGINX_ORIGIN=http://localhost:8080.
test('nginx sends no referrer and no indexing for a shared prescription', async ({ request }) => {
  const origin = process.env.E2E_NGINX_ORIGIN;
  test.skip(!origin, 'set E2E_NGINX_ORIGIN to the running web-prod image');
  const answer = await request.get(`${String(origin)}/rx/${'x'.repeat(43)}`);
  expect(answer.status()).toBe(200);
  const headers = answer.headers();
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['x-robots-tag']).toBe('noindex');
  expect(headers['cache-control']).toBe('no-cache');
});

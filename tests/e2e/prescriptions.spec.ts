import { request as playwrightRequest, type BrowserContext, type Page } from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import { createEncounterClinic, type EncounterClinic } from './fixtures/encounter-clinic.ts';
import { signaturePng } from './fixtures/png.ts';
import { apiAs, expectNoSidewaysScroll, go, signedInPage } from './fixtures/session.ts';
import { expect, expectNoAxeViolations, expectNoCspViolations, test } from './fixtures/test.ts';

// Prescriptions against the real API (plans/10-consultations.md, M20). Every change is made in a clinic
// this spec creates (as consultation-writing.spec.ts), never in Sunrise, which is only read. The API must
// run with MAIL_TRANSPORT=file and its CORS_ALLOWED_ORIGINS and APP_PUBLIC_URL set to the preview origin.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
// eslint-disable-next-line no-empty-pattern -- Playwright needs the destructured first argument
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'creates a clinic: one browser is enough');
});

let clinic: EncounterClinic;
let doctor: Page;
let owner: Page;
const contexts: BrowserContext[] = [];
const PATIENT = 'Juana Pasyente';
let consultationPath = '';
let profileId = '';
let sunriseConsultation = '';
const PASSWORD = 'an-e2e-clinic-password-2026';

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

test('reception and the owner cannot read a Sunrise prescription', async () => {
  const request = await playwrightRequest.newContext();
  // Sunrise is only read. The doctor's list gives a consultation that has a prescription.
  const sunriseDoctor = await apiAs({ request, account: accounts.doctor });
  const list = await sunriseDoctor.get('/encounters?status=finalized&pageSize=20');
  expect(list.ok()).toBe(true);
  const ids = ((await list.json()) as { data: { id: string }[] }).data.map((row) => row.id);
  let withPrescription = '';
  for (const id of ids) {
    if ((await sunriseDoctor.get(`/encounters/${id}/prescription/print`)).ok()) {
      withPrescription = id;
      break;
    }
  }
  expect(withPrescription).not.toBe('');
  for (const account of [accounts.receptionist, accounts.owner]) {
    const them = await apiAs({ request, account });
    expect((await them.get(`/encounters/${withPrescription}/prescription/print`)).status()).toBe(
      403,
    );
  }
  sunriseConsultation = withPrescription;
  await request.dispose();
});

test('a clinic is created with a doctor who has no PRC number and no signature', async ({
  browser,
  baseURL,
}) => {
  const request = await playwrightRequest.newContext();
  clinic = await createEncounterClinic(request);
  await request.dispose();
  const doctorWindow = await signedInPage({
    browser,
    baseURL,
    account: { email: clinic.doctor.email, password: clinic.doctor.password },
  });
  const ownerWindow = await signedInPage({ browser, baseURL, account: clinic.owner });
  doctor = doctorWindow.page;
  owner = ownerWindow.page;
  contexts.push(doctorWindow.context, ownerWindow.context);

  // Another clinic's doctor cannot find a Sunrise consultation.
  const elsewhere = await playwrightRequest.newContext();
  const stranger = await apiAs({
    request: elsewhere,
    account: { email: clinic.doctor.email, password: clinic.doctor.password },
  });
  expect(
    (await stranger.get(`/encounters/${sunriseConsultation}/prescription/print`)).status(),
  ).toBe(404);
  await elsewhere.dispose();

  const patient = clinic.patients[0];
  await go(doctor, `/appointments/${patient?.appointmentId ?? ''}`);
  await doctor.getByRole('link', { name: `Start consultation for ${PATIENT}` }).click();
  await doctor.getByRole('button', { name: 'Start consultation' }).click();
  await expect(heading(doctor, 'Consultation')).toBeVisible();
  consultationPath = new URL(doctor.url()).pathname;
  await doctor
    .getByRole('textbox', { name: 'Assessment', exact: true })
    .fill('Fever for two days.');
  await expect(
    doctor.getByRole('region', { name: 'Assessment', exact: true }).getByText(/^Saved at /),
  ).toBeVisible({ timeout: 10_000 });

  await go(owner, '/practitioners');
  const href = await owner
    .getByRole('link', { name: new RegExp(clinic.doctor.displayName) })
    .first()
    .getAttribute('href');
  profileId = (href ?? '').split('/').pop() ?? '';
  expect(profileId).toMatch(/^[0-9a-f-]{36}$/);
});

test('the doctor writes a two-medicine prescription, reorders it and saves', async () => {
  await go(doctor, consultationPath);
  const section = doctor.getByRole('region', { name: 'Prescription', exact: true });
  await section.getByRole('button', { name: 'Write a prescription' }).click();
  const generic = doctor.getByRole('textbox', { name: /Generic name/ });
  const instructions = doctor.getByRole('textbox', { name: /Instructions/ });
  await generic.nth(0).fill('Paracetamol');
  await instructions.nth(0).fill('One tablet every six hours');
  await doctor.getByRole('button', { name: 'Add medicine' }).click();
  await generic.nth(1).fill('Amoxicillin');
  await instructions.nth(1).fill('One capsule three times a day');
  await doctor
    .getByRole('button', { name: /^Move up/ })
    .last()
    .click();
  await expect(generic.nth(0)).toHaveValue('Amoxicillin');
  await expect(generic.nth(1)).toHaveValue('Paracetamol');
  await expectNoAxeViolations(doctor);
  await doctor.getByRole('button', { name: 'Save prescription' }).click();
  await expect(doctor.getByText('Prescription saved.', { exact: true })).toBeVisible();
});

test('signing warns, then is refused, for the missing PRC number; the owner adds it', async () => {
  await go(doctor, consultationPath);
  await expect(doctor.getByText(/needs the PRC licence number/)).toBeVisible();
  await expect(doctor.getByText('Ask a clinic admin to add it.')).toBeVisible();
  await doctor.getByRole('button', { name: 'Sign consultation' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Sign' }).click();
  await expect(doctor.getByText(/Nothing was signed\./).first()).toBeVisible();
  await expect(doctor.getByRole('button', { name: 'Sign consultation' })).toBeVisible();
  await expectNoAxeViolations(doctor);

  await go(owner, `/practitioners/${profileId}/edit`);
  await owner.getByLabel(/^PRC license number/).fill('0123456');
  await owner.getByRole('button', { name: 'Save changes' }).click();
  await expect(owner.getByText(/saved/i).first()).toBeVisible();
});

test('signing is refused for the missing signature; the doctor stores one and signs', async () => {
  await go(doctor, consultationPath);
  await expect(
    doctor.getByText(/Store a signature, or choose to sign by hand/).first(),
  ).toBeVisible();
  await doctor.getByRole('button', { name: 'Sign consultation' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Sign' }).click();
  await expect(doctor.getByText(/Nothing was signed\./).first()).toBeVisible();

  await doctor.getByRole('link', { name: 'Prescription settings' }).first().click();
  await expect(heading(doctor, 'Prescription settings')).toBeVisible();
  await doctor.getByRole('button', { name: 'Store a signature' }).click();
  const dialog = doctor.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Upload a picture' }).check();
  await dialog
    .getByLabel('Picture of your signature')
    .setInputFiles({ name: 'signature.png', mimeType: 'image/png', buffer: signaturePng() });
  await dialog.getByLabel('Current password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Save signature' }).click();
  await expect(doctor.getByText('Signature stored.', { exact: true })).toBeVisible();

  await go(doctor, consultationPath);
  await expect(doctor.getByText(/Store a signature, or choose to sign by hand/)).toHaveCount(0);
  await doctor.getByRole('button', { name: 'Sign consultation' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Sign' }).click();
  await expect(doctor.getByText('Consultation signed.', { exact: true })).toBeVisible();
  await expect(doctor.getByText('RX-000001').first()).toBeVisible();
});

test('it prints embedded, with one logged read per opening and none on focus', async () => {
  await go(doctor, consultationPath);
  const reads: string[] = [];
  doctor.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes('/prescription/print')) {
      reads.push(request.url());
    }
  });
  await doctor.getByRole('link', { name: 'Print prescription' }).click();
  const sheet = doctor.getByRole('region', { name: 'Prescription sheet' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('RX-000001')).toBeVisible();
  await expect(sheet.getByText('PRC No. 0123456')).toBeVisible();
  const image = sheet.locator('img[src^="data:image/png"]');
  await expect(image).toHaveCount(1);
  await expect(sheet.getByText(/Amoxicillin/)).toBeVisible();
  expect(reads).toHaveLength(1);
  await doctor.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await doctor.waitForTimeout(500);
  expect(reads).toHaveLength(1);
  await expectNoAxeViolations(doctor);
  await expectNoCspViolations(doctor);
  await doctor.setViewportSize({ width: 360, height: 800 });
  await expectNoAxeViolations(doctor);
  await expectNoSidewaysScroll(doctor, 'the print page at 360 px');
  await doctor.setViewportSize({ width: 1280, height: 800 });
});

test('the doctor saves a header line and the hand line; the specimen and the branch phone show', async () => {
  await go(doctor, `/practitioners/${profileId}/prescriptions`);
  await doctor.getByRole('button', { name: 'Add line' }).click();
  await doctor.getByRole('textbox', { name: /^Header line 1/ }).fill('Pediatric Clinic E2E');
  await doctor.getByRole('radio', { name: 'Leave a line to sign by hand' }).check();
  await doctor.getByRole('button', { name: 'Save settings' }).click();
  await expect(doctor.getByText('Prescription settings saved.', { exact: true })).toBeVisible();

  await go(owner, `/clinic/branches/${clinic.branchId}`);
  await owner.getByRole('button', { name: 'Edit' }).click();
  await owner.getByLabel('Contact phone').fill('+639171234567');
  await owner.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(owner.getByText('+639171234567')).toBeVisible();

  await go(doctor, `/practitioners/${profileId}/prescriptions`);
  const specimen = doctor.getByRole('region', { name: 'Prescription sheet' });
  await expect(specimen.getByText('Pediatric Clinic E2E')).toBeVisible();
  await expect(specimen.getByText(/639171234567|0917 123 4567|917/)).toBeVisible();
  await expectNoAxeViolations(doctor);
});

test('the owner removes the doctor’s signature without seeing it', async () => {
  const images: string[] = [];
  owner.on('request', (request) => {
    if (/\/signature(\?|$)/.test(request.url()) && request.method() === 'GET') {
      images.push(request.url());
    }
  });
  // The doctor chose the hand line, so put the stored signature back first would add a write; the
  // owner's page shows the section while one is stored.
  await go(owner, `/practitioners/${profileId}/prescriptions`);
  await expect(owner.getByRole('img', { name: /signature/i })).toHaveCount(0);
  await owner.getByRole('button', { name: 'Remove signature' }).click();
  await owner.getByRole('alertdialog').getByRole('button', { name: 'Remove signature' }).click();
  await expect(owner.getByText('Signature removed.', { exact: true })).toBeVisible();
  expect(images).toEqual([]);
});

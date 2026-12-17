import { request as playwrightRequest, type BrowserContext, type Page } from '@playwright/test';

import {
  bookWalkIn,
  createEncounterClinic,
  type EncounterClinic,
} from './fixtures/encounter-clinic.ts';
import { go, reload, signedInPage, expectNoSidewaysScroll } from './fixtures/session.ts';
import {
  expect,
  expectNoAxeViolations,
  expectNoCspViolations,
  test,
  watchCsp,
} from './fixtures/test.ts';

// Writing consultations against the real API (plans/10-consultations.md, M6): start, intake, the
// doctor's note, "someone else saved first", diagnoses, signing, amending, voiding, the lists and the
// patient's past consultations. Every change is made in a clinic this spec creates (a platform admin
// creates it, its people are invited), never in Sunrise; clinics cannot be deleted, so each run leaves
// one "E2E Consultations ..." clinic behind. The API must run with MAIL_TRANSPORT=file and its
// CORS_ALLOWED_ORIGINS and APP_PUBLIC_URL set to the preview origin (http://localhost:4173).
// A page load may wait for the API's limit on session restores (see `go`), so tests get time.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
// eslint-disable-next-line no-empty-pattern -- Playwright needs the destructured first argument
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'creates a clinic: one browser is enough');
});

let clinic: EncounterClinic;
let doctor: Page;
let nurse: Page;
/** A second window of the doctor, left open on the same consultation. */
let other: Page;
const contexts: BrowserContext[] = [];

const [FIRST, SECOND] = ['Juana Pasyente', 'Pedro Pasyente'];
let firstId = '';
let firstPath = '';
let voidedPath = '';
let secondPath = '';
let nextPath = '';

const consultationPath = (page: Page): string => new URL(page.url()).pathname;
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
/** The text of the page after a save finished in this part. */
const saved = (page: Page, name: string) =>
  expect(region(page, name).getByText(/^Saved at /)).toBeVisible({ timeout: 10_000 });

async function startFromAppointment(page: Page, index: number): Promise<void> {
  const patient = clinic.patients[index];
  await go(page, `/appointments/${patient?.appointmentId ?? ''}`);
  await page
    .getByRole('link', { name: `Start consultation for ${patient?.fullName ?? ''}` })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Start a consultation' })).toBeVisible();
  await page.getByRole('button', { name: 'Start consultation' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
  ).toBeVisible();
}

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

test('a clinic is created with a doctor, a nurse and two walk-ins', async ({
  browser,
  baseURL,
}) => {
  const request = await playwrightRequest.newContext();
  clinic = await createEncounterClinic(request);
  await request.dispose();
  expect(clinic.patients.map((patient) => patient.fullName)).toEqual([FIRST, SECOND]);

  const doctorWindow = await signedInPage({ browser, baseURL, account: clinic.doctor });
  doctor = doctorWindow.page;
  const nurseWindow = await signedInPage({ browser, baseURL, account: clinic.nurse });
  nurse = nurseWindow.page;
  contexts.push(doctorWindow.context, nurseWindow.context);
});

test('the doctor starts a consultation from the walk-in; a second press opens the same one', async () => {
  // A second window opens the start page before anyone starts.
  other = await doctor.context().newPage();
  await watchCsp(other);
  await go(other, `/consultations/new?appointment=${clinic.patients[0]?.appointmentId ?? ''}`);
  await expect(other.getByRole('button', { name: 'Start consultation' })).toBeVisible();

  await go(doctor, `/appointments/${clinic.patients[0]?.appointmentId ?? ''}`);
  await expect(doctor.getByText('Checked in', { exact: true }).first()).toBeVisible();
  await expect(doctor.getByRole('link', { name: 'Open consultation' })).toHaveCount(0);
  await doctor.getByRole('link', { name: `Start consultation for ${FIRST}` }).click();
  await expect(
    doctor.getByRole('heading', { level: 1, name: 'Start a consultation' }),
  ).toBeVisible();
  await expectNoAxeViolations(doctor);
  await doctor.getByRole('button', { name: 'Start consultation' }).click();
  await expect(
    doctor.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
  ).toBeVisible();
  await expect(doctor.getByRole('heading', { level: 2, name: FIRST })).toBeVisible();
  await expect(doctor.getByText('In progress')).toBeVisible();
  await expect(
    doctor.getByText(`Only ${clinic.doctor.displayName} can sign this consultation.`),
  ).toBeVisible();
  firstPath = consultationPath(doctor);
  firstId = firstPath.split('/').pop() ?? '';
  expect(firstPath).toMatch(/^\/consultations\/[0-9a-f-]{36}$/);
  await expectNoAxeViolations(doctor);

  // The second window's press finds the consultation that now exists, and opens it.
  await other.getByRole('button', { name: 'Start consultation' }).click();
  await expect(other).toHaveURL(new RegExp(`${firstPath}$`));
  await expect(
    other.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
  ).toBeVisible();

  // The appointment now leads to it.
  await go(doctor, `/appointments/${clinic.patients[0]?.appointmentId ?? ''}`);
  await expect(doctor.getByRole('link', { name: 'Open consultation' })).toHaveAttribute(
    'href',
    firstPath,
  );
  await expect(doctor.getByRole('link', { name: /^Start consultation/ })).toHaveCount(0);
});

test('the nurse records the intake: the chief complaint and vital signs, never the notes', async () => {
  await go(nurse, firstPath);
  await expect(nurse.getByRole('heading', { level: 2, name: FIRST })).toBeVisible();
  await expect(nurse.getByRole('textbox', { name: 'Subjective', exact: true })).toHaveCount(0);

  await nurse.getByRole('textbox', { name: 'Chief complaint' }).fill('Cough for three days');
  await nurse.keyboard.press('Tab');
  await saved(nurse, 'Chief complaint');

  await nurse.getByRole('button', { name: 'Record vital signs' }).click();
  const dialog = nurse.getByRole('dialog', { name: 'Record vital signs' });
  await dialog.getByRole('button', { name: 'Save vital signs' }).click();
  await expect(dialog.getByText('Enter at least one measurement.').first()).toBeVisible();
  await dialog.getByLabel('Systolic (mmHg)').fill('120');
  await dialog.getByLabel('Diastolic (mmHg)').fill('80');
  await dialog.getByLabel('Temperature (°C)').fill('37.2');
  await dialog.getByLabel('Weight (kg)').fill('68.45');
  await expectNoAxeViolations(nurse);
  await dialog.getByRole('button', { name: 'Save vital signs' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(nurse.getByText('120/80 mmHg')).toBeVisible();
  await expect(nurse.getByText('37.2 °C')).toBeVisible();
  await expect(nurse.getByText('68.45 kg')).toBeVisible();

  // A set typed by mistake is removed again.
  await nurse.getByRole('button', { name: 'Record vital signs' }).click();
  await nurse.getByRole('dialog').getByLabel('Heart rate (beats per minute)').fill('720');
  await nurse.getByRole('dialog').getByRole('button', { name: 'Save vital signs' }).click();
  await expect(nurse.getByText('Enter 20 to 250 beats per minute.').first()).toBeVisible();
  await nurse.getByRole('dialog').getByLabel('Heart rate (beats per minute)').fill('72');
  await nurse.getByRole('dialog').getByRole('button', { name: 'Save vital signs' }).click();
  await expect(nurse.getByText('72 /min')).toBeVisible();
  await nurse
    .getByRole('button', { name: /^Remove the set measured/ })
    .last()
    .click();
  await nurse.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(nurse.getByText('72 /min')).toHaveCount(0);
  await expect(nurse.getByText('120/80 mmHg')).toBeVisible();

  await reload(nurse);
  await expect(nurse.getByRole('textbox', { name: 'Chief complaint' })).toHaveValue(
    'Cough for three days',
  );
  await expect(nurse.getByText('120/80 mmHg')).toBeVisible();
  await expectNoAxeViolations(nurse);
  await expectNoCspViolations(nurse);
});

test('the doctor writes the notes: saved while typing, and still there after a reload', async () => {
  await go(doctor, firstPath);
  await expect(doctor.getByRole('textbox', { name: 'Chief complaint' })).toHaveValue(
    'Cough for three days',
  );
  await expect(doctor.getByText('120/80 mmHg')).toBeVisible();

  // Saved by the pause in typing alone: the field keeps the focus.
  const subjective = doctor.getByRole('textbox', { name: 'Subjective', exact: true });
  await subjective.fill('Dry cough, no fever.');
  await expect(subjective).toBeFocused();
  await saved(doctor, 'Subjective');

  await doctor
    .getByRole('textbox', { name: 'Assessment', exact: true })
    .fill('Viral upper respiratory infection.');
  await doctor.keyboard.press('Tab');
  await saved(doctor, 'Assessment');

  await reload(doctor);
  await expect(doctor.getByRole('textbox', { name: 'Subjective', exact: true })).toHaveValue(
    'Dry cough, no fever.',
  );
  await expect(doctor.getByRole('textbox', { name: 'Assessment', exact: true })).toHaveValue(
    'Viral upper respiratory infection.',
  );
  await expectNoAxeViolations(doctor);
});

test('diagnoses: add, make primary, edit and remove', async () => {
  const add = async (description: string, code: string, primary: boolean) => {
    await doctor.getByRole('button', { name: 'Add diagnosis' }).click();
    const dialog = doctor.getByRole('dialog', { name: 'Add diagnosis' });
    await dialog.getByLabel('Description').fill(description);
    if (code) await dialog.getByLabel('ICD-10 code').fill(code);
    if (primary) await dialog.getByRole('checkbox', { name: 'Primary diagnosis' }).check();
    await dialog.getByRole('button', { name: 'Save diagnosis' }).click();
    await expect(dialog).toHaveCount(0);
  };
  const list = region(doctor, 'Diagnoses');

  await doctor.getByRole('button', { name: 'Add diagnosis' }).click();
  const dialog = doctor.getByRole('dialog', { name: 'Add diagnosis' });
  await dialog.getByLabel('Description').fill('Cough');
  await dialog.getByLabel('ICD-10 code').fill('J6');
  await dialog.getByRole('button', { name: 'Save diagnosis' }).click();
  await expect(dialog.getByText('Enter a code such as J06.9 or A90.').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);

  await add('Acute upper respiratory infection', 'j06.9', true);
  await expect(list).toContainText('J06.9');
  await expect(list).toContainText('Primary');
  await add('Allergic rhinitis, to be ruled out', '', false);
  await expect(list.getByText('No code')).toBeVisible();

  await list
    .getByRole('button', { name: 'Make primary for Allergic rhinitis, to be ruled out' })
    .click();
  await expect(
    list.getByRole('button', { name: 'Make primary for Acute upper respiratory infection' }),
  ).toBeVisible();
  await expect(
    list.getByRole('button', { name: 'Make primary for Allergic rhinitis, to be ruled out' }),
  ).toHaveCount(0);

  await list.getByRole('button', { name: 'Edit Allergic rhinitis, to be ruled out' }).click();
  const edit = doctor.getByRole('dialog', { name: 'Edit diagnosis' });
  await edit.getByLabel('ICD-10 code').fill('J30.4');
  await edit.getByRole('button', { name: 'Save diagnosis' }).click();
  await expect(list).toContainText('J30.4');

  await add('Dehydration, mild', '', false);
  await list.getByRole('button', { name: 'Remove Dehydration, mild' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(list.getByText('Dehydration, mild')).toHaveCount(0);
  await expectNoAxeViolations(doctor);
});

test('the same consultation edited in two windows: "someone else saved first", nothing lost', async () => {
  await go(other, firstPath);
  await expect(other.getByRole('textbox', { name: 'Objective', exact: true })).toBeVisible();

  // Window two saves a note: the version moves on.
  await other.getByRole('textbox', { name: 'Objective', exact: true }).fill('Clear lungs.');
  await other.keyboard.press('Tab');
  await saved(other, 'Objective');

  // Window one still holds the older version and writes the plan.
  const plan = doctor.getByRole('textbox', { name: 'Plan', exact: true });
  await plan.fill('Rest and fluids.');
  await doctor.keyboard.press('Tab');
  const alert = doctor.getByRole('alert', { name: /Someone else changed this consultation/ });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Objective: empty → Clear lungs.');
  await expect(plan).toHaveValue('Rest and fluids.');
  await expect(doctor.getByRole('textbox', { name: 'Objective', exact: true })).toHaveValue(
    'Clear lungs.',
  );
  await expectNoAxeViolations(doctor);

  // Nothing is saved until the doctor says so.
  await doctor.getByRole('button', { name: 'Save again' }).click();
  await saved(doctor, 'Plan');
  await expect(alert).toHaveCount(0);

  await reload(doctor);
  await expect(doctor.getByRole('textbox', { name: 'Plan', exact: true })).toHaveValue(
    'Rest and fluids.',
  );
  await expect(doctor.getByRole('textbox', { name: 'Objective', exact: true })).toHaveValue(
    'Clear lungs.',
  );
});

test('signing: asked first, then read-only and the appointment is completed', async () => {
  await doctor.getByRole('button', { name: 'Sign consultation' }).click();
  const confirm = doctor.getByRole('alertdialog', { name: `Sign the consultation of ${FIRST}?` });
  await expect(confirm).toContainText('Signing cannot be undone.');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(doctor.getByRole('button', { name: 'Sign consultation' })).toBeVisible();

  await doctor.getByRole('button', { name: 'Sign consultation' }).click();
  await doctor.getByRole('alertdialog').getByRole('button', { name: 'Sign' }).click();
  await expect(doctor.getByText(/^Signed by E2E Doctor on /)).toBeVisible();
  await expect(doctor.getByText('Consultation signed.', { exact: true })).toBeVisible();
  await expect(doctor.getByRole('textbox')).toHaveCount(0);
  await expect(doctor.getByRole('button', { name: 'Sign consultation' })).toHaveCount(0);
  await expect(doctor.getByRole('button', { name: 'Void consultation' })).toHaveCount(0);
  await expectNoAxeViolations(doctor);

  await go(doctor, `/appointments/${clinic.patients[0]?.appointmentId ?? ''}`);
  await expect(doctor.getByText('Completed', { exact: true }).first()).toBeVisible();
  await expect(doctor.getByRole('link', { name: 'Open consultation' })).toHaveAttribute(
    'href',
    firstPath,
  );
});

test('a window left editing finds the consultation signed, and keeps what was typed', async () => {
  // `other` still holds the draft, from before it was signed.
  const plan = other.getByRole('textbox', { name: 'Plan', exact: true });
  await expect(plan).toBeVisible();
  await plan.fill('Rest, fluids and paracetamol.');
  await other.keyboard.press('Tab');
  const box = other.getByRole('region', {
    name: 'Not saved: this consultation was signed or voided',
  });
  await expect(box).toBeVisible();
  await expect(box).toContainText('Rest, fluids and paracetamol.');
  await expect(other.getByText(/^Signed by E2E Doctor on /)).toBeVisible();
  await expect(other.getByRole('textbox')).toHaveCount(0);
  await expectNoAxeViolations(other);

  // It becomes an amendment, which the doctor adds below the signed note.
  await box.getByRole('button', { name: 'Add an amendment' }).click();
  const dialog = other.getByRole('dialog', { name: 'Add an amendment' });
  await expect(dialog.getByLabel('Correction')).toHaveValue(/Rest, fluids and paracetamol\./);
  await dialog.getByRole('button', { name: 'Add amendment' }).click();
  await expect(dialog.getByText('Say why it is corrected.').first()).toBeVisible();
  await dialog.getByLabel('Reason').fill('Added after signing');
  await dialog.getByRole('button', { name: 'Add amendment' }).click();
  await expect(dialog).toHaveCount(0);
  const amendments = region(other, 'Amendments');
  await expect(amendments).toContainText('Rest, fluids and paracetamol.');
  await expect(amendments).toContainText('Reason: Added after signing');
  await expect(amendments).toContainText('E2E Doctor');
  // The signed note itself is untouched.
  await expect(region(other, 'Plan')).toContainText('Rest and fluids.');
  await expectNoAxeViolations(other);
  await other.close();
});

test('a draft started by mistake is voided, and a new consultation starts for its appointment', async () => {
  await startFromAppointment(doctor, 1);
  secondPath = consultationPath(doctor);
  await doctor.getByRole('button', { name: 'Void consultation' }).click();
  const dialog = doctor.getByRole('dialog', { name: 'Void this consultation?' });
  await dialog.getByRole('button', { name: 'Void consultation' }).click();
  await expect(dialog.getByText('Say why this consultation is voided.').first()).toBeVisible();
  await dialog.getByLabel('Reason').fill('Started for the wrong patient');
  await expectNoAxeViolations(doctor);
  await dialog.getByRole('button', { name: 'Void consultation' }).click();
  await expect(doctor.getByText(/Voided on .+: Started for the wrong patient/)).toBeVisible();
  await expect(doctor.getByRole('textbox')).toHaveCount(0);
  voidedPath = consultationPath(doctor);

  // Its appointment is still checked in: it has no consultation now.
  await go(doctor, `/appointments/${clinic.patients[1]?.appointmentId ?? ''}`);
  await expect(doctor.getByText('Not started')).toBeVisible();
  await doctor.getByRole('link', { name: `Start consultation for ${SECOND}` }).click();
  await doctor.getByRole('button', { name: 'Start consultation' }).click();
  await expect(
    doctor.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
  ).toBeVisible();
  secondPath = consultationPath(doctor);
  expect(secondPath).not.toBe(voidedPath);
  await expect(doctor.getByText('In progress')).toBeVisible();
});

test('the lists: unsigned, signed and voided, for the doctor or everyone', async () => {
  await go(doctor, '/consultations');
  await expect(
    doctor.getByRole('heading', { level: 1, name: 'Consultations', exact: true }),
  ).toBeVisible();
  await expect(doctor.getByRole('combobox', { name: 'Practitioner' })).toHaveValue(
    clinic.doctor.membershipId,
  );
  const unsigned = doctor.getByRole('table', { name: 'Unsigned consultations' });
  await expect(unsigned.getByRole('link', { name: SECOND })).toHaveAttribute('href', secondPath);
  await expect(unsigned.getByRole('link', { name: FIRST })).toHaveCount(0);
  await expectNoAxeViolations(doctor);

  await doctor.getByRole('tab', { name: 'Signed', exact: true }).click();
  await expect(doctor).toHaveURL(/status=finalized/);
  const signed = doctor.getByRole('table', { name: 'Signed consultations' });
  await expect(signed.getByRole('link', { name: FIRST })).toHaveAttribute('href', firstPath);
  await expect(signed.getByRole('link', { name: SECOND })).toHaveCount(0);

  await doctor.getByRole('tab', { name: 'Voided' }).click();
  await expect(doctor).toHaveURL(/status=voided/);
  await expect(
    doctor.getByRole('table', { name: 'Voided consultations' }).getByRole('link', { name: SECOND }),
  ).toHaveAttribute('href', voidedPath);

  // The nurse is no practitioner: everyone's, and her address keeps the tab.
  await go(nurse, '/consultations?status=finalized');
  await expect(nurse.getByRole('combobox', { name: 'Practitioner' })).toHaveValue('all');
  await expect(
    nurse.getByRole('table', { name: 'Signed consultations' }).getByRole('link', { name: FIRST }),
  ).toBeVisible();
  await nurse
    .getByRole('combobox', { name: 'Practitioner' })
    .selectOption(clinic.doctor.membershipId);
  await expect(nurse).toHaveURL(new RegExp(`practitioner=${clinic.doctor.membershipId}`));
  await expect(
    nurse.getByRole('table', { name: 'Signed consultations' }).getByRole('link', { name: FIRST }),
  ).toBeVisible();
  await expectNoAxeViolations(nurse);
});

test('a new visit shows the past one beside it, read only when asked', async () => {
  const request = await playwrightRequest.newContext();
  const appointmentId = await bookWalkIn({
    request,
    clinic,
    patientId: clinic.patients[0]?.id ?? '',
  });
  await request.dispose();
  await go(doctor, `/appointments/${appointmentId}`);
  await doctor.getByRole('link', { name: `Start consultation for ${FIRST}` }).click();
  await doctor.getByRole('button', { name: 'Start consultation' }).click();
  await expect(
    doctor.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
  ).toBeVisible();
  nextPath = consultationPath(doctor);
  expect(nextPath).not.toBe(firstPath);

  const reads: string[] = [];
  doctor.on('request', (request) => {
    const url = request.url();
    if (
      request.method() === 'GET' &&
      /\/(patients\/[^/]+\/encounters|encounters\/[^/?]+)(\?|$)/.test(url)
    ) {
      reads.push(new URL(url).pathname.replace('/api/v1', ''));
    }
  });
  const today = doctor.getByRole('textbox', { name: 'Plan', exact: true });
  await today.fill('Today’s plan, typed first.');
  const past = region(doctor, 'Past consultations');
  await expect(past).toContainText('recorded in the clinic’s audit log');
  expect(reads).toEqual([]);

  await past.getByRole('button', { name: 'Show past consultations' }).click();
  const entries = past.getByRole('list', { name: 'Past consultations' });
  await expect(entries.getByText('This consultation')).toBeVisible();
  await expect(entries).toContainText('Cough for three days');
  await expect(entries).toContainText('Acute upper respiratory infection (J06.9)');
  await expect(entries).toContainText('1 amendment');
  expect(reads).toEqual([`/patients/${clinic.patients[0]?.id ?? ''}/encounters`]);
  await expectNoAxeViolations(doctor);

  // One record read per press, and none by merely being there.
  await past.getByRole('button', { name: /^View the consultation of/ }).click();
  await expect(doctor.getByRole('heading', { name: /^Consultation of / })).toBeFocused();
  const record = (name: RegExp) => doctor.getByRole('region', { name });
  await expect(record(/^Plan, /)).toContainText('Rest and fluids.');
  await expect(record(/^Diagnoses, /)).toContainText('J06.9');
  await expect(record(/^Amendments, /)).toContainText('Rest, fluids and paracetamol.');
  await expect(past.getByRole('textbox')).toHaveCount(0);
  expect(reads.filter((read) => read === `/encounters/${firstId}`)).toHaveLength(1);
  await expectNoAxeViolations(doctor);

  await past.getByRole('button', { name: /^Hide record/ }).click();
  await expect(record(/^Plan, /)).toHaveCount(0);
  await past.getByRole('button', { name: /^View the consultation of/ }).click();
  await expect(record(/^Plan, /)).toContainText('Rest and fluids.');
  expect(reads.filter((read) => read === `/encounters/${firstId}`)).toHaveLength(2);

  // Hiding the section and showing it again reads nothing; today's note was never touched.
  const historyReads = reads.filter((read) => read.includes('/patients/')).length;
  await past.getByRole('button', { name: 'Hide past consultations' }).click();
  await past.getByRole('button', { name: 'Show past consultations' }).click();
  expect(reads.filter((read) => read.includes('/patients/'))).toHaveLength(historyReads);
  await expect(today).toHaveValue('Today’s plan, typed first.');
  await today.blur();
  await saved(doctor, 'Plan');
});

test('every consultation page fits a phone and passes the accessibility check', async () => {
  for (const [name, path] of [
    ['a draft', nextPath],
    ['a signed one', firstPath],
    ['a voided one', voidedPath],
    ['the lists', '/consultations?status=finalized'],
  ] as const) {
    for (const width of [1280, 360]) {
      await doctor.setViewportSize({ width, height: 800 });
      await go(doctor, path);
      await expect(doctor.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      await expect(doctor.getByRole('main')).not.toContainText('Loading');
      await expectNoSidewaysScroll(doctor, `${name} at ${width}px`);
      await expectNoAxeViolations(doctor);
    }
  }
  await expectNoCspViolations(doctor);
});

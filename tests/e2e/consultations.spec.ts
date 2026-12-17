import { request as playwrightRequest, type Page } from '@playwright/test';

import { accounts } from './fixtures/accounts.ts';
import { apiAs, go, signedInPage, expectNoSidewaysScroll } from './fixtures/session.ts';
import { expect, expectNoAxeViolations, expectNoCspViolations, test } from './fixtures/test.ts';

// Reading consultations against the real API (plans/10-consultations.md, M6). Read-only: it opens the
// records the backend's `npm run db:seed:dev` made at Sunrise Clinic (a nurse's drafts for Lourdes
// Navarro, a signed and amended consultation for Angela Reyes) and writes nothing; every change is in
// consultation-writing.spec.ts, in a clinic of its own. The seed must have run today. Each account
// signs in once per run (the API allows 5 per 15 minutes), and the two accounts whose API answer is
// checked sign in a second time for that.
// A page load may wait for the API's limit on session restores (see `go`), so tests get time.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
// eslint-disable-next-line no-empty-pattern -- Playwright needs the destructured first argument
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'one browser is enough for this pass');
});

interface Seeded {
  /** The newest signed and the newest unsigned consultation, and what they belong to. */
  signed: { id: string; appointmentId: string; patientId: string };
  draft: { id: string; appointmentId: string; patientId: string };
}
let seeded: Seeded;

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const noAccess = (page: Page) =>
  page.getByRole('heading', { level: 1, name: "You don't have access to this page" });

test('the seed has today’s consultations', async () => {
  const request = await playwrightRequest.newContext();
  const doctor = await apiAs({ request, account: accounts.doctor });
  const newest = async (status: string) => {
    const answer = await doctor.get(`/encounters?status=${status}&pageSize=1`);
    expect(answer.ok()).toBe(true);
    const [first] = ((await answer.json()) as { data: Record<string, unknown>[] }).data;
    expect(first, `an ${status} consultation (has the seed run today?)`).toBeDefined();
    const row = first as { id: string; appointmentId: string; patient: { id: string } };
    return { id: row.id, appointmentId: row.appointmentId, patientId: row.patient.id };
  };
  seeded = { signed: await newest('finalized'), draft: await newest('draft') };
  await request.dispose();
});

for (const [who, account] of [
  ['the receptionist', accounts.receptionist],
  ['the owner', accounts.owner],
] as const) {
  test(`${who} has no way into medical records`, async ({ browser, baseURL }) => {
    const { context, page } = await signedInPage({ browser, baseURL, account });
    await expect(nav(page).getByRole('link', { name: 'Consultations' })).toHaveCount(0);

    // A typed address shows "no access", and asks for nothing.
    for (const path of [`/consultations/${seeded.signed.id}`, '/consultations']) {
      await go(page, path);
      await expect(noAccess(page)).toBeVisible();
    }
    await expectNoAxeViolations(page);

    // The appointment and the patient pages carry no trace of a consultation.
    await go(page, `/appointments/${seeded.draft.appointmentId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Appointment' })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Start consultation|Open consultation/ }),
    ).toHaveCount(0);
    await expect(page.getByText('Consultation', { exact: true })).toHaveCount(0);
    await go(page, `/patients/${seeded.draft.patientId}`);
    await expect(
      page.getByText('Allergies and other clinical information are visible to doctors and nurses.'),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Allergies' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Consultations' })).toHaveCount(0);
    await expectNoCspViolations(page);
    await context.close();

    // And the server itself refuses them.
    const request = await playwrightRequest.newContext();
    const api = await apiAs({ request, account });
    expect((await api.get(`/encounters/${seeded.signed.id}`)).status()).toBe(403);
    expect((await api.get(`/patients/${seeded.signed.patientId}/encounters`)).status()).toBe(403);
    await request.dispose();
  });
}

test.describe('the nurse', () => {
  test('opens an unsigned consultation and sees it as a nurse may', async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedInPage({ browser, baseURL, account: accounts.nurse });
    await nav(page).getByRole('link', { name: 'Consultations' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Consultations', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Unsigned', selected: true })).toBeVisible();
    // Not a practitioner herself: everyone's.
    await expect(page.getByRole('combobox', { name: 'Practitioner' })).toHaveValue('all');
    await expectNoAxeViolations(page);

    const unsigned = page.getByRole('table', { name: 'Unsigned consultations' });
    await unsigned.getByRole('link', { name: 'Lourdes Navarro' }).first().click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Consultation', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Lourdes Navarro' })).toBeVisible();
    await expect(page).toHaveTitle('Consultation');
    // The clinical summary, first: allergies in one of their three states (backend 5.4a).
    const summary = page.getByRole('region', { name: 'Clinical summary' });
    await expect(summary.getByRole('region', { name: 'Allergies' })).toContainText(
      /Allergies not yet asked|No known allergies \(confirmed|Severe|Moderate|Mild|Severity not known/,
    );
    await expect(page.getByText('None recorded')).toHaveCount(0);
    await expect(page.getByText(/^Only .+ can sign this consultation\.$/)).toBeVisible();

    // Intake is hers: the chief complaint and the vital signs.
    await expect(page.getByRole('textbox', { name: 'Chief complaint' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record vital signs' })).toBeVisible();
    // The doctor's part is text, never a disabled field.
    for (const note of ['Subjective', 'Objective', 'Assessment', 'Plan']) {
      await expect(page.getByRole('region', { name: note, exact: true })).toBeVisible();
      await expect(page.getByRole('textbox', { name: note, exact: true })).toHaveCount(0);
    }
    for (const name of [
      'Sign consultation',
      'Void consultation',
      'Add diagnosis',
      'Change practitioner',
    ]) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await expectNoAxeViolations(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await expectNoSidewaysScroll(page, 'the page');
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Nothing of the patient's other consultations is read until she asks.
    const history: string[] = [];
    page.on('request', (request) => {
      if (/\/patients\/[^/]+\/encounters/.test(request.url())) history.push(request.url());
    });
    const past = page.getByRole('region', { name: 'Past consultations' });
    await expect(past).toBeVisible();
    expect(history).toEqual([]);
    await past.getByRole('button', { name: 'Show past consultations' }).click();
    const list = past.getByRole('list', { name: 'Past consultations' });
    await expect(list.getByText('This consultation')).toBeVisible();
    await expect(list.getByRole('button', { name: /^View/ })).toHaveCount(1);
    expect(history).toHaveLength(1);
    await expectNoAxeViolations(page);
    await expectNoCspViolations(page);
    await context.close();
  });
});

test.describe('the doctor', () => {
  test('reads a signed consultation with its diagnoses and amendment', async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await signedInPage({ browser, baseURL, account: accounts.doctor });
    await nav(page).getByRole('link', { name: 'Consultations' }).click();
    // A practitioner starts on her own list.
    await expect(page.getByRole('combobox', { name: 'Practitioner' })).not.toHaveValue('all');
    await page.getByRole('tab', { name: 'Signed', exact: true }).click();
    await expect(page).toHaveURL(/status=finalized/);
    await page
      .getByRole('table', { name: 'Signed consultations' })
      .getByRole('link', { name: 'Angela Reyes' })
      .first()
      .click();

    await expect(page.getByRole('heading', { level: 2, name: 'Angela Reyes' })).toBeVisible();
    await expect(page.getByText(/^Signed by .+ on /)).toBeVisible();
    const diagnoses = page.getByRole('region', { name: 'Diagnoses', exact: true });
    await expect(diagnoses).toContainText('Acute upper respiratory infection');
    await expect(diagnoses).toContainText('J06.9');
    await expect(diagnoses).toContainText('Primary');
    await expect(page.getByRole('region', { name: 'Amendments', exact: true })).toBeVisible();
    // Signed: nothing to type in, but a signer may still correct it.
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add an amendment' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign consultation' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Void consultation' })).toHaveCount(0);
    await expectNoAxeViolations(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await expectNoSidewaysScroll(page, 'the page');
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Her appointment is completed, and leads back to the consultation.
    await go(page, `/appointments/${seeded.signed.appointmentId}`);
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open consultation' })).toHaveAttribute(
      'href',
      `/consultations/${seeded.signed.id}`,
    );
    await expect(page.getByRole('link', { name: /Start consultation/ })).toHaveCount(0);
    await expectNoAxeViolations(page);

    // Her patient page lists it only when asked.
    await go(page, `/patients/${seeded.signed.patientId}`);
    const section = page.getByRole('region', { name: 'Consultations' });
    await expect(section.getByRole('button', { name: 'Show consultations' })).toBeVisible();
    await section.getByRole('button', { name: 'Show consultations' }).click();
    await expect(section.getByText('Signed').first()).toBeVisible();
    await expect(
      section.getByText('Acute upper respiratory infection (J06.9), primary').first(),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await expectNoCspViolations(page);
    await context.close();
  });
});

test.describe('another clinic', () => {
  test('cannot open a Sunrise consultation, whoever asks', async ({ browser, baseURL }) => {
    const path = `/consultations/${seeded.signed.id}`;

    // A doctor in Lakeside: the API says "not found", never whose it is.
    const first = await browser.newContext(baseURL ? { baseURL } : {});
    const doctor = await first.newPage();
    await doctor.setViewportSize({ width: 1280, height: 800 });
    await go(doctor, '/login');
    await doctor.getByLabel('Email').fill(accounts.multiClinic.email);
    await doctor.getByLabel('Password').fill(accounts.multiClinic.password);
    await doctor.getByRole('button', { name: 'Sign in' }).click();
    await doctor.getByRole('button', { name: /Lakeside Family Clinic/ }).click();
    await go(doctor, path);
    await expect(
      doctor.getByRole('heading', { level: 1, name: 'We could not find this consultation' }),
    ).toBeVisible();
    await expect(doctor.getByText('Reyes')).toHaveCount(0);
    await expectNoAxeViolations(doctor);
    await first.close();

    // Lakeside's owner holds no clinical role at all.
    const { context, page } = await signedInPage({
      browser,
      baseURL,
      account: accounts.lakesideOwner,
    });
    await go(page, path);
    await expect(noAccess(page)).toBeVisible();
    await expect(page.getByText('Reyes')).toHaveCount(0);
    await context.close();
  });
});

import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { serveSummary } from '@/test/clinical-summary.ts';
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ConsultationPage } from './ConsultationPage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';
const ID = 'en1';

function signIn(permissions = ['encounters.read', 'patients.read', 'directory.read']) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: null,
    membershipId: null,
  });
}

const member = (fullName: string) => ({ membershipId: `m-${fullName}`, fullName });
const signed = {
  status: 'finalized',
  chiefComplaint: 'Cough for three days',
  subjective: 'Dry cough.\nNo fever.',
  objective: 'Clear lungs.',
  assessment: 'Viral upper respiratory infection.',
  plan: 'Rest and fluids.',
  vitalSigns: [
    {
      id: 'v1',
      measuredAt: '2026-12-07T01:10:00.000Z',
      systolicMmhg: 120,
      diastolicMmhg: 80,
      heartRateBpm: 72,
      respiratoryRate: null,
      temperatureC: 37.2,
      oxygenSaturationPct: null,
      weightKg: 68.45,
      heightCm: 170.5,
      bmi: 23.5,
      recordedBy: member('Nina Nurse'),
    },
  ],
  diagnoses: [
    {
      id: 'd1',
      icd10Code: 'J06.9',
      description: 'Acute upper respiratory infection',
      isPrimary: true,
    },
    { id: 'd2', icd10Code: null, description: 'Dehydration, mild', isPrimary: false },
  ],
  amendments: [
    {
      id: 'a1',
      text: 'Patient also reports a sore throat.',
      reason: 'Patient corrected the history',
      author: member('Dr. Dan Doctor'),
      createdAt: '2026-12-07T03:00:00.000Z',
    },
  ],
  finalizedAt: '2026-12-07T02:00:00.000Z',
  finalizedBy: member('Dr. Dan Doctor'),
};

/** Serves the record (counting its logged reads), the patient, the branch and the clinic. */
function serve({
  record = encounterAnswer({ id: ID }),
  timezone = null,
  answer,
}: {
  record?: ReturnType<typeof encounterAnswer>;
  timezone?: string | null;
  answer?: () => Response;
} = {}) {
  let reads = 0;
  server.use(
    http.get(`${API}/encounters/${ID}`, () => {
      reads += 1;
      return answer ? answer() : HttpResponse.json({ data: record });
    }),
    // No patient record is read: allergies left it (backend 5.4a); an unexpected request fails.
    http.get(`${API}/branches/${MAIN}`, () =>
      HttpResponse.json({ data: { id: MAIN, name: 'Main', timezone, isActive: true } }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  summaryReads = serveSummary();
  return () => reads;
}
/** Reads of the patient's clinical summary, also logged (set by `serve`). */
let summaryReads = (): number => 0;

const render = () =>
  renderWithProviders(<ConsultationPage encounterId={ID} />, {
    queryClient: createQueryClient({
      onForbidden: () => undefined,
      onClinicLost: () => undefined,
      onTenantMismatch: () => undefined,
    }),
  });
const ready = () => screen.findByText('Main');
const region = (name: string) => within(screen.getByRole('region', { name }));
/** The text shown beside a label in a details list. */
const detail = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

beforeEach(() => {
  // 10:00 AM on 7 December in Manila; 9 PM on 6 December in New York (the runner).
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
  sessionStore.set({ status: 'signed-out' });
});

describe('ConsultationPage: a draft', () => {
  it('shows who, where, when and the empty parts, reading the record once', async () => {
    const reads = serve();
    const { container } = render();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Consultation' }),
    ).toBeInTheDocument();
    await ready();
    expect(document.title).toBe('Consultation');
    expect(screen.getByRole('heading', { level: 2, name: 'Juan Dela Cruz' })).toBeInTheDocument();
    expect(detail('Patient number')).toBe('P-000001');
    expect(detail('Sex')).toBe('Male');
    expect(detail('Birth date')).toBe('Mar 2, 1985 (41 years)');
    expect(detail('Branch')).toBe('Main');
    expect(detail('Practitioner')).toBe('Dr. Dan Doctor, MD');
    expect(detail('Started')).toBe('Mon, Dec 7, 2026 at 9:05 AM');
    expect(detail('Status')).toBe('In progress');
    // The clinical summary sits first, allergies at its top (plans/10-consultations.md P10-37).
    expect(await screen.findByText('Allergies not yet asked')).toBeInTheDocument();
    const sections = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(sections.slice(0, 2)).toEqual(['Juan Dela Cruz', 'Clinical summary']);
    expect(region('Chief complaint').getByText('Not recorded')).toBeInTheDocument();
    expect(region('Vital signs').getByText('No vital signs recorded')).toBeInTheDocument();
    for (const note of ['Subjective', 'Objective', 'Assessment', 'Plan']) {
      expect(region(note).getByText('Not written yet')).toBeInTheDocument();
    }
    expect(region('Diagnoses').getByText('No diagnoses yet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Amendments' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Times are in/)).not.toBeInTheDocument();
    // Two logged reads on opening: the record and the clinical summary.
    expect(reads()).toBe(1);
    expect(summaryReads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('is not read again when the window regains focus', async () => {
    const reads = serve();
    render();
    await ready();
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
  });

  it('says when the birth date is not recorded', async () => {
    serve({
      record: encounterAnswer({
        id: ID,
        patient: { ...encounterAnswer().patient, birthDate: null, sex: 'unknown' },
      }),
    });
    render();
    await ready();
    expect(detail('Birth date')).toBe('Not recorded');
    expect(detail('Sex')).toBe('Not recorded');
  });

  it('shows the times in the branch’s own zone, and says so', async () => {
    serve({ timezone: 'Pacific/Honolulu' });
    render();
    await ready();
    expect(detail('Started')).toBe('Sun, Dec 6, 2026 at 3:05 PM');
    expect(screen.getByText('Times are in Pacific/Honolulu.')).toBeInTheDocument();
  });

  it('shows the clinical summary to anyone who may read it, never "None recorded"', async () => {
    signIn(['encounters.read']);
    serve();
    render();
    await ready();
    expect(await screen.findByText('Allergies not yet asked')).toBeInTheDocument();
    expect(screen.queryByText('None recorded')).not.toBeInTheDocument();
  });

  it('is read once, with the summary, and neither again on focus', async () => {
    const reads = serve();
    render();
    await screen.findByText('Allergies not yet asked');
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([reads(), summaryReads()]).toEqual([1, 1]);
  });
});

describe('ConsultationPage: a signed and a voided record', () => {
  it('shows every part of a signed record, its signature and its amendments', async () => {
    serve({ record: encounterAnswer({ id: ID, ...signed }) });
    const { container } = render();
    await ready();
    expect(detail('Status')).toBe('Signed');
    expect(region('Chief complaint').getByText('Cough for three days')).toBeInTheDocument();
    expect(region('Subjective').getByText(/Dry cough\.\s+No fever\./)).toBeInTheDocument();
    const vitals = region('Vital signs');
    expect(vitals.getByText('120/80 mmHg')).toBeInTheDocument();
    expect(vitals.getByText('120 over 80 millimetres of mercury')).toBeInTheDocument();
    expect(vitals.getByText('37.2 °C')).toBeInTheDocument();
    expect(vitals.getByText('68.45 kg')).toBeInTheDocument();
    expect(vitals.getByText('23.5')).toBeInTheDocument();
    expect(vitals.getByText('9:10 AM, recorded by Nina Nurse')).toBeInTheDocument();
    const diagnoses = region('Diagnoses').getAllByRole('listitem');
    expect(diagnoses[0]).toHaveTextContent('Acute upper respiratory infection');
    expect(diagnoses[0]).toHaveTextContent('J06.9');
    expect(diagnoses[0]).toHaveTextContent('Primary');
    expect(diagnoses[1]).toHaveTextContent('No code');
    expect(
      screen.getByText('Signed by Dr. Dan Doctor on Dec 7, 2026 at 10:00 AM'),
    ).toBeInTheDocument();
    const amendment = region('Amendments').getByRole('listitem');
    expect(amendment).toHaveTextContent('Patient also reports a sore throat.');
    expect(amendment).toHaveTextContent('Reason: Patient corrected the history');
    expect(amendment).toHaveTextContent('Dr. Dan Doctor, Dec 7, 2026 at 11:00 AM');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says a voided record was voided, and why', async () => {
    serve({
      record: encounterAnswer({
        id: ID,
        status: 'voided',
        voidedAt: '2026-12-07T01:30:00.000Z',
        voidReason: 'Started for the wrong patient',
      }),
    });
    render();
    await ready();
    expect(detail('Status')).toBe('Voided');
    expect(
      screen.getByText('Voided on Dec 7, 2026 at 9:30 AM: Started for the wrong patient'),
    ).toBeInTheDocument();
  });
});

describe('ConsultationPage: failures', () => {
  it.each([
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION_FAILED'],
  ])(
    'says it cannot find an unknown or another clinic’s consultation (%i)',
    async (status, code) => {
      serve({
        answer: () =>
          HttpResponse.json({ error: { status, code, message: 'x', requestId: 'r' } }, { status }),
      });
      const { container } = render();
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'We could not find this consultation',
        }),
      ).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    },
  );

  it('shows a server error with its request id, and reads again only when asked', async () => {
    let fail = true;
    const reads = serve({
      answer: () =>
        fail
          ? HttpResponse.json(
              { error: { status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'req-e' } },
              { status: 500 },
            )
          : HttpResponse.json({ data: encounterAnswer({ id: ID }) }),
    });
    render();
    expect(await screen.findByText('Reference: req-e')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reads()).toBe(1);
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await ready();
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
  });
});

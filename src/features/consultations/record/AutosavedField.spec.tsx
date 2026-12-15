import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import {
  API,
  apiRefusal,
  ENCOUNTER_ID,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, chiefComplaint: 'Fever', ...over });

/** Answers each save with `answer`, keeping what was sent. */
function serveSaves(answer: (body: Record<string, unknown>) => Response) {
  const sent: { body: Record<string, unknown>; tenant: string | null }[] = [];
  server.use(
    http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ body, tenant: request.headers.get('x-expected-tenant-id') });
      return answer(body);
    }),
  );
  return sent;
}
const savedAs = (body: Record<string, unknown>) =>
  HttpResponse.json({
    data: record({
      chiefComplaint: body.chiefComplaint,
      version: Number(body.version) + 1,
      updatedAt: '2026-12-07T02:00:00.000Z',
    }),
  });

const field = () => screen.findByRole('textbox', { name: /Chief complaint/ });
/** Types, then leaves the field: a save at once, as after the 3-second pause. */
async function typeAndLeave(user: ReturnType<typeof userEvent.setup>, text: string) {
  const box = await field();
  await user.clear(box);
  if (text) await user.type(box, text);
  await user.tab();
}

beforeEach(() => {
  // 10:00 AM on 7 December in Manila; 9 PM on 6 December in New York (the runner).
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signInWith();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('AutosavedField, the chief complaint: the nurse’s intake', () => {
  it('saves the chief complaint in the opened clinic and says when, without reading the record again', async () => {
    const reads = serveConsultation(record());
    const sent = serveSaves(savedAs);
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    expect(await field()).toHaveValue('Fever');
    await typeAndLeave(user, 'Cough for three days');
    expect(await screen.findByText('Saved at 10:00 AM')).toBeInTheDocument();
    expect(sent).toEqual([
      { body: { version: 1, chiefComplaint: 'Cough for three days' }, tenant: 'clinic-a' },
    ]);
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('sends the next save with the version of the last answer, and nothing when nothing changed', async () => {
    serveConsultation(record());
    const sent = serveSaves(savedAs);
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, 'Cough');
    await screen.findByText('Saved at 10:00 AM');
    await user.click(await field());
    await user.tab();
    await typeAndLeave(user, 'Cough and fever');
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[1]?.body).toEqual({ version: 2, chiefComplaint: 'Cough and fever' });
  });

  it('clears it with null when emptied', async () => {
    serveConsultation(record());
    const sent = serveSaves(savedAs);
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, '');
    await waitFor(() => {
      expect(sent[0]?.body).toEqual({ version: 1, chiefComplaint: null });
    });
  });

  it('takes 1 000 characters and no more', async () => {
    serveConsultation(record({ chiefComplaint: null }));
    const sent = serveSaves(savedAs);
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await field());
    await user.paste('a'.repeat(1001));
    await user.tab();
    await waitFor(() => {
      expect(sent[0]?.body.chiefComplaint).toBe('a'.repeat(1000));
    });
    expect(screen.getByText('1000 of 1000 characters')).toBeInTheDocument();
  });

  it('shows the notes as text to a nurse, never as fields', async () => {
    serveConsultation(record({ subjective: 'Dry cough.' }));
    renderConsultationPage();
    await field();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByText('Dry cough.')).toBeInTheDocument();
  });

  it('is text only without intake, and on a signed or voided record', async () => {
    signInWith(['encounters.read', 'patients.read']);
    serveConsultation(record());
    const first = renderConsultationPage();
    await screen.findByText('Fever');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    first.unmount();

    signInWith();
    serveConsultation(record({ status: 'finalized' }));
    renderConsultationPage();
    await screen.findByText('Fever');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('AutosavedField, the chief complaint: when a save fails', () => {
  it('keeps the text, says it was not saved and why, and saves again when asked', async () => {
    serveConsultation(record());
    let refuse = true;
    const sent = serveSaves((body) =>
      refuse ? apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }) : savedAs(body),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, 'Cough');
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    expect(await field()).toHaveValue('Cough');
    refuse = false;
    await user.click(screen.getByRole('button', { name: 'Save again' }));
    expect(await screen.findByText('Saved at 10:00 AM')).toBeInTheDocument();
    // The failed save changed nothing on the server: the same version goes again.
    expect(sent.map(({ body }) => body.version)).toEqual([1, 1]);
  });

  it('says a refused field under it', async () => {
    serveConsultation(record());
    serveSaves(() =>
      apiRefusal({
        status: 400,
        code: 'VALIDATION_FAILED',
        details: [{ field: 'chiefComplaint', code: 'TOO_LONG', message: 'Too long.' }],
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, 'Cough');
    expect(await field()).toHaveAccessibleDescription(/This is too long\./);
  });

  it('says a nurse cannot change what the server refused them', async () => {
    serveConsultation(record());
    serveSaves(() => apiRefusal({ status: 403, code: 'FORBIDDEN' }));
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, 'Cough');
    expect(
      await screen.findByText('You cannot change this part of the consultation.'),
    ).toBeInTheDocument();
  });

  it('“someone else saved first”: reads it again once, keeps my text, lists what changed and saves only when asked', async () => {
    const newer = record({
      chiefComplaint: 'Fever and chills',
      version: 3,
      vitalSigns: [
        {
          id: 'v1',
          measuredAt: '2026-12-07T01:50:00.000Z',
          systolicMmhg: null,
          diastolicMmhg: null,
          heartRateBpm: 90,
          respiratoryRate: null,
          temperatureC: 38.5,
          oxygenSaturationPct: null,
          weightKg: null,
          heightCm: null,
          bmi: null,
          recordedBy: { membershipId: 'm-n', fullName: 'Nina Nurse' },
        },
      ],
    });
    const reads = serveConsultation(record(), newer);
    let first = true;
    const sent = serveSaves((body) => {
      if (first) {
        first = false;
        return apiRefusal({ status: 409, code: 'VERSION_CONFLICT' });
      }
      return savedAs(body);
    });
    const user = userEvent.setup();
    renderConsultationPage();
    await typeAndLeave(user, 'Headache');
    const alert = await screen.findByRole('alert', {
      name: /Someone else changed this consultation/,
    });
    expect(
      within(alert).getByText(/Chief complaint: Fever → Fever and chills/),
    ).toBeInTheDocument();
    expect(within(alert).getByText(/You also changed this/)).toBeInTheDocument();
    expect(within(alert).getByText('Vital signs: none → 1 set')).toBeInTheDocument();
    expect(reads()).toBe(2);
    expect(await field()).toHaveValue('Headache');
    // The newer record is on the page.
    expect(screen.getByText('38.5 °C', { exact: false })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Save again' }));
    await waitFor(() => {
      expect(sent[1]?.body).toEqual({ version: 3, chiefComplaint: 'Headache' });
    });
    await waitFor(() => {
      expect(screen.queryByRole('alert', { name: /Someone else/ })).not.toBeInTheDocument();
    });
    expect(reads()).toBe(2);
  });

  it('signed or voided meanwhile: shows it read-only, with what was typed in a box to copy', async () => {
    const reads = serveConsultation(
      record(),
      record({
        status: 'finalized',
        version: 4,
        finalizedAt: '2026-12-07T01:58:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
      }),
    );
    const sent = serveSaves(() => apiRefusal({ status: 409, code: 'RECORD_FINALIZED' }));
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    await typeAndLeave(user, 'Headache since morning');
    const box = await screen.findByRole('region', {
      name: 'Not saved: this consultation was signed or voided',
    });
    expect(within(box).getByText('Headache since morning')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText(/Signed by Dr. Dan Doctor/)).toBeInTheDocument();
    expect(reads()).toBe(2);
    await user.click(within(box).getByRole('button', { name: 'Copy text' }));
    expect(await navigator.clipboard.readText()).toBe('Chief complaint:\nHeadache since morning');
    expect(await within(box).findByText('Copied')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(await axe(container)).toHaveNoViolations();
  });
});

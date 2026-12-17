import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import {
  API,
  apiRefusal,
  DOCTOR,
  ENCOUNTER_ID,
  renderConsultationPage,
  serveConsultation,
  signInWith,
} from '@/test/consultation-page.tsx';
import { encounterAnswer, prescriptionAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';
import { currentRow, historyRow, pastRecord, serveHistory } from '@/test/past-consultations.ts';

const HAWAII = 'a0000000-0000-4000-8000-000000000002';
const VIEW = 'View the consultation of Tue, Nov 3, 2026, 9:05 AM';
const HIDE = 'Hide record of Tue, Nov 3, 2026, 9:05 AM';

/** The past record, counting its reads (each one is logged). */
function servePast(answer: () => Response = () => HttpResponse.json({ data: pastRecord() })) {
  const asked = { reads: 0 };
  server.use(
    http.get(`${API}/encounters/en2`, () => {
      asked.reads += 1;
      return answer();
    }),
  );
  return asked;
}

async function openList(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText('Main');
  await user.click(screen.getByRole('button', { name: 'Show past consultations' }));
  await screen.findByRole('list', { name: 'Past consultations' });
}
const heading = () => screen.findByRole('heading', { name: 'Consultation of Nov 3, 2026' });
const region = (name: string) => within(screen.getByRole('region', { name }));

beforeEach(() => {
  signInWith(DOCTOR);
});
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
});

describe('PastRecord: a past consultation read in place', () => {
  it('reads it once when View is pressed, and shows all of it read-only', async () => {
    const reads = serveConsultation();
    serveHistory();
    const past = servePast();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    await openList(user);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(past.reads).toBe(0);
    await user.click(screen.getByRole('button', { name: VIEW }));
    expect(await heading()).toHaveFocus();
    expect(past.reads).toBe(1);
    expect(region('Chief complaint, Nov 3, 2026').getByText('Sore throat')).toBeInTheDocument();
    expect(region('Subjective, Nov 3, 2026').getByText('Pain on swallowing.')).toBeInTheDocument();
    expect(region('Plan, Nov 3, 2026').getByText('Fluids.')).toBeInTheDocument();
    expect(region('Diagnoses, Nov 3, 2026').getByText('Acute pharyngitis')).toBeInTheDocument();
    expect(region('Amendments, Nov 3, 2026').getByText('Also had fever.')).toBeInTheDocument();
    expect(region('Vital signs, Nov 3, 2026').getByText('No vital signs recorded')).toBeTruthy();
    expect(screen.getByText(/Signed by Dr. Ben Lim on Nov 3, 2026/)).toBeInTheDocument();
    // Nothing in it can be changed.
    for (const part of ['Subjective', 'Plan', 'Diagnoses', 'Amendments', 'Chief complaint']) {
      const shown = region(`${part}, Nov 3, 2026`);
      expect(shown.queryByRole('textbox')).toBeNull();
      expect(shown.queryByRole('button')).toBeNull();
    }
    // Today's note is still there to write in, under its own name.
    expect(screen.getByRole('textbox', { name: 'Plan' })).toBeInTheDocument();
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('forgets it on Hide record, keeps the focus there, and reads it again on View', async () => {
    serveConsultation();
    serveHistory();
    const past = servePast();
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    await user.click(screen.getByRole('button', { name: HIDE }));
    expect(screen.queryByText('Pain on swallowing.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: VIEW })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    expect(past.reads).toBe(2);
  });

  it('opens one at a time, in the visit’s own branch zone', async () => {
    serveConsultation();
    serveHistory({
      rows: [
        currentRow(),
        historyRow(),
        historyRow({
          id: 'en3',
          startedAt: '2026-10-01T20:00:00.000Z',
          branch: { id: HAWAII, name: 'Hawaii' },
        }),
      ],
    });
    servePast();
    server.use(
      http.get(`${API}/encounters/en3`, () =>
        HttpResponse.json({
          data: pastRecord({
            id: 'en3',
            branchId: HAWAII,
            startedAt: '2026-10-01T20:00:00.000Z',
          }),
        }),
      ),
      http.get(`${API}/branches/${HAWAII}`, () =>
        HttpResponse.json({
          data: { id: HAWAII, name: 'Hawaii', timezone: 'Pacific/Honolulu', isActive: false },
        }),
      ),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    await user.click(
      screen.getByRole('button', { name: 'View the consultation of Thu, Oct 1, 2026, 10:00 AM' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Consultation of Oct 1, 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Times are in Pacific/Honolulu.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Consultation of Nov 3, 2026' })).toBeNull();
    expect(screen.getByRole('button', { name: VIEW })).toBeInTheDocument();
  });

  it.each([
    [404, 'NOT_FOUND', false],
    [500, 'INTERNAL_ERROR', true],
  ])('shows a %i in place, leaving today’s note as it is', async (status, code, retried) => {
    serveConsultation();
    serveHistory();
    let fail = true;
    const past = servePast(() =>
      fail ? apiRefusal({ status, code }) : HttpResponse.json({ data: pastRecord() }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    expect(await screen.findByText('Details for support')).toBeInTheDocument();
    expect(past.reads).toBe(1);
    expect(screen.getByRole('textbox', { name: 'Plan' })).toBeInTheDocument();
    if (!retried) {
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      return;
    }
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await heading();
    expect(past.reads).toBe(2);
  });

  it('is readable by a nurse', async () => {
    signInWith();
    serveConsultation();
    serveHistory();
    servePast();
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    expect(screen.getByText('Pain on swallowing.')).toBeInTheDocument();
  });
});

describe('PastRecord beside today’s note', () => {
  it('never loses what is being written, and never changes the open record’s version', async () => {
    const reads = serveConsultation();
    serveHistory();
    servePast(() => HttpResponse.json({ data: pastRecord({ version: 9 }) }));
    const sent: Record<string, unknown>[] = [];
    server.use(
      http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        sent.push(body);
        const { version, ...changes } = body;
        return HttpResponse.json({
          data: encounterAnswer({ id: ENCOUNTER_ID, ...changes, version: Number(version) + 1 }),
        });
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await screen.findByText('Main');
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), 'Rest.');
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    await user.click(screen.getByRole('button', { name: HIDE }));
    await user.click(screen.getByRole('button', { name: 'Hide past consultations' }));
    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveValue('Rest.');
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), ' Fluids.');
    await user.tab();
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent).toEqual([
      { version: 1, plan: 'Rest.' },
      { version: 2, plan: 'Rest. Fluids.' },
    ]);
    expect(reads()).toBe(1);
  });

  it('shows nothing of the other clinic after a switch', async () => {
    serveConsultation();
    serveHistory();
    servePast();
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    server.use(
      http.get(`${API}/encounters/${ENCOUNTER_ID}`, () =>
        apiRefusal({ status: 404, code: 'NOT_FOUND' }),
      ),
    );
    const before = sessionStore.get();
    act(() => {
      if (before.status === 'signed-in') {
        sessionStore.set({ ...before, activeTenantId: 'clinic-b' });
      }
    });
    expect(
      await screen.findByRole('heading', { name: 'We could not find this consultation' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Pain on swallowing.')).not.toBeInTheDocument();
    expect(screen.queryByText('Sore throat')).not.toBeInTheDocument();
  });

  it('shows the past consultation’s prescription read-only, with its number', async () => {
    serveConsultation();
    serveHistory();
    servePast(() =>
      HttpResponse.json({
        data: pastRecord({
          prescription: prescriptionAnswer({
            prescriptionNumber: 'RX-000007',
            issuedAt: '2026-11-03T02:00:00.000Z',
          }),
        }),
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await openList(user);
    await user.click(screen.getByRole('button', { name: VIEW }));
    await heading();
    const shown = region('Prescription, Nov 3, 2026');
    expect(shown.getByText('Amoxicillin')).toBeInTheDocument();
    expect(shown.getByText('RX-000007')).toBeInTheDocument();
    expect(shown.getByText('Issued Nov 3, 2026 at 10:00 AM')).toBeInTheDocument();
    expect(shown.queryByRole('textbox')).toBeNull();
    expect(shown.queryByRole('button')).toBeNull();
  });
});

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

const set = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  measuredAt: '2026-12-07T01:10:00.000Z',
  systolicMmhg: null,
  diastolicMmhg: null,
  heartRateBpm: 72,
  respiratoryRate: null,
  temperatureC: null,
  oxygenSaturationPct: null,
  weightKg: null,
  heightCm: null,
  bmi: null,
  recordedBy: { membershipId: 'm-n', fullName: 'Nina Nurse' },
  ...over,
});
const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, ...over });

/** Answers each new set with `answer`, keeping what was sent. */
function serveNewSets(answer?: (body: Record<string, unknown>) => Response | undefined) {
  const sent: { body: Record<string, unknown>; key: string | null; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/encounters/${ENCOUNTER_ID}/vital-signs`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({
        body,
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return (
        answer?.(body) ??
        HttpResponse.json(
          {
            data: record({
              version: 2,
              vitalSigns: [set('v-new', { ...body, measuredAt: '2026-12-07T02:00:00.000Z' })],
            }),
          },
          { status: 201 },
        )
      );
    }),
  );
  return sent;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Record vital signs' }));
  return screen.getByRole('dialog', { name: 'Record vital signs' });
}
const save = (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) =>
  user.click(within(dialog).getByRole('button', { name: 'Save vital signs' }));

beforeEach(() => {
  // 10:00 AM on 7 December in Manila; 9 PM on 6 December in New York (the runner).
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signInWith();
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('VitalSignsDialog: recording a set', () => {
  it('sends the measurements as numbers, with a key and the opened clinic, and shows the answer', async () => {
    const reads = serveConsultation();
    const sent = serveNewSets();
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    const dialog = await openDialog(user);
    expect(await axe(document.body)).toHaveNoViolations();
    await user.type(within(dialog).getByLabelText('Systolic (mmHg)'), '120');
    await user.type(within(dialog).getByLabelText('Diastolic (mmHg)'), '80');
    await user.type(within(dialog).getByLabelText('Temperature (°C)'), '37.2');
    await user.type(within(dialog).getByLabelText('Weight (kg)'), '68.45');
    await save(user, dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      systolicMmhg: 120,
      diastolicMmhg: 80,
      temperatureC: 37.2,
      weightKg: 68.45,
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]?.tenant).toBe('clinic-a');
    expect(screen.getByText('120/80 mmHg')).toBeInTheDocument();
    expect(reads()).toBe(1);
    // Focus goes back to the button that opened it.
    expect(screen.getByRole('button', { name: 'Record vital signs' })).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('checks the limits before sending, and says what is wrong under each field', async () => {
    serveConsultation();
    const sent = serveNewSets();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await save(user, dialog);
    expect(within(dialog).getAllByText('Enter at least one measurement.').length).toBeGreaterThan(
      0,
    );
    await user.type(within(dialog).getByLabelText('Temperature (°C)'), '45.1');
    await user.type(within(dialog).getByLabelText('Systolic (mmHg)'), '120');
    await save(user, dialog);
    expect(within(dialog).getByLabelText('Temperature (°C)')).toHaveAccessibleDescription(
      /Enter 30\.0 to 45\.0 °C\./,
    );
    expect(within(dialog).getByLabelText('Diastolic (mmHg)')).toHaveAccessibleDescription(
      /Enter both blood pressure numbers, or neither\./,
    );
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Temperature');
    expect(sent).toEqual([]);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('takes an earlier time today in the branch’s zone, never one still to come', async () => {
    serveConsultation();
    const sent = serveNewSets();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Heart rate (beats per minute)'), '72');
    await user.click(within(dialog).getByRole('radio', { name: 'Earlier today' }));
    const time = within(dialog).getByRole('group', { name: 'Time measured' });
    await user.selectOptions(within(time).getByLabelText('Hour'), '10');
    await user.selectOptions(within(time).getByLabelText('Minute'), '30');
    await user.selectOptions(within(time).getByLabelText('AM or PM'), 'AM');
    await save(user, dialog);
    expect(
      within(dialog).getAllByText('This time has not come yet. Choose an earlier time.').length,
    ).toBeGreaterThan(0);
    expect(sent).toEqual([]);

    await user.selectOptions(within(time).getByLabelText('Hour'), '9');
    await user.selectOptions(within(time).getByLabelText('Minute'), '15');
    await save(user, dialog);
    await waitFor(() => {
      expect(sent[0]?.body).toEqual({ heartRateBpm: 72, measuredAt: '2026-12-07T01:15:00.000Z' });
    });
  });

  it('puts the API’s field complaints under their fields, and sends again with the same key', async () => {
    serveConsultation();
    let refuse = true;
    const sent = serveNewSets(() =>
      refuse
        ? apiRefusal({
            status: 400,
            code: 'VALIDATION_FAILED',
            details: [{ field: 'temperatureC', code: 'OUT_OF_RANGE', message: 'Out of range.' }],
          })
        : undefined,
    );
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Temperature (°C)'), '37.2');
    await save(user, dialog);
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Temperature (°C)')).toHaveAccessibleDescription(
        /This is outside the allowed range\./,
      );
    });
    refuse = false;
    await save(user, dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.key).toBe(sent[0]?.key);
  });

  it('records one set for a double press', async () => {
    serveConsultation();
    const sent = serveNewSets();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Heart rate (beats per minute)'), '72');
    await user.dblClick(within(dialog).getByRole('button', { name: 'Save vital signs' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(1);
  });

  it('offers no more than 20 sets, and says so when the server counts one more', async () => {
    serveConsultation(
      record({ vitalSigns: Array.from({ length: 20 }, (_, index) => set(`v${index}`)) }),
    );
    const first = renderConsultationPage();
    expect(
      await screen.findByText('A consultation can have at most 20 sets of vital signs.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record vital signs' })).not.toBeInTheDocument();
    first.unmount();

    serveConsultation();
    serveNewSets(() => apiRefusal({ status: 409, code: 'CONFLICT' }));
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('Heart rate (beats per minute)'), '72');
    await save(user, dialog);
    expect(
      await within(dialog).findByText('A consultation can have at most 20 sets of vital signs.'),
    ).toBeInTheDocument();
  });

  it('is not offered without intake, or once signed', async () => {
    signInWith(['encounters.read', 'patients.read']);
    serveConsultation(record({ vitalSigns: [set('v1')] }));
    const first = renderConsultationPage();
    await screen.findByText('72 /min');
    expect(screen.queryByRole('button', { name: /Record vital signs|Remove/ })).toBeNull();
    first.unmount();

    signInWith();
    serveConsultation(record({ status: 'finalized', vitalSigns: [set('v1')] }));
    renderConsultationPage();
    await screen.findByText('72 /min');
    expect(screen.queryByRole('button', { name: /Record vital signs|Remove/ })).toBeNull();
  });
});

describe('VitalSigns: removing a mistyped set', () => {
  it('asks first, then removes it and shows the answer', async () => {
    const reads = serveConsultation(
      record({
        vitalSigns: [
          set('v1'),
          set('v2', { heartRateBpm: 80, measuredAt: '2026-12-07T01:20:00.000Z' }),
        ],
      }),
    );
    const removed: string[] = [];
    server.use(
      http.delete(`${API}/encounters/${ENCOUNTER_ID}/vital-signs/:setId`, ({ params, request }) => {
        removed.push(`${String(params.setId)} ${request.headers.get('x-expected-tenant-id')}`);
        return HttpResponse.json({ data: record({ version: 3, vitalSigns: [set('v1')] }) });
      }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    const second = { name: 'Remove the set measured at 9:20 AM' };
    expect(await screen.findAllByRole('button', { name: /^Remove/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', second));
    const confirm = screen.getByRole('alertdialog', { name: 'Remove these vital signs?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(removed).toEqual([]);

    await user.click(screen.getByRole('button', second));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1);
    });
    expect(removed).toEqual(['v2 clinic-a']);
    expect(screen.queryByText('80 /min')).not.toBeInTheDocument();
    expect(reads()).toBe(1);
  });

  it('says why a removal failed, and keeps the set', async () => {
    serveConsultation(record({ vitalSigns: [set('v1')] }));
    server.use(
      http.delete(`${API}/encounters/${ENCOUNTER_ID}/vital-signs/v1`, () =>
        apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }),
      ),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: /^Remove/ }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    expect(await screen.findByText(/The set was not removed/)).toBeInTheDocument();
    expect(screen.getByText('72 /min')).toBeInTheDocument();
  });
});

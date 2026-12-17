import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import { allergy, condition, serveSummary, summaryAnswer } from '@/test/clinical-summary.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ClinicalSummary } from '../ClinicalSummary.tsx';

const API = 'http://localhost:3000/api/v1';
const NURSE = ['encounters.read', 'encounters.intake'];
const DOCTOR = [...NURSE, 'encounters.document'];

function signIn(permissions: string[] = DOCTOR) {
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

interface Sent {
  path: string;
  body: Record<string, unknown>;
  key: string | null;
  tenant: string | null;
}
/** Every new entry, answered with `answer` (201 by default). */
function serveCreates(answer?: () => Response | undefined) {
  const sent: Sent[] = [];
  server.use(
    http.post(`${API}/patients/p1/:section`, async ({ request, params }) => {
      sent.push({
        path: `/${String(params.section)}`,
        body: (await request.json()) as Record<string, unknown>,
        key: request.headers.get('idempotency-key'),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return answer?.() ?? HttpResponse.json({ data: { id: 'new' } }, { status: 201 });
    }),
  );
  return sent;
}
const refusal = (status: number, code: string, details: unknown[] = []) =>
  HttpResponse.json(
    { error: { status, code, message: 'Refused.', requestId: 'req-1', details } },
    { status },
  );

const render = ({ readOnly = false }: { readOnly?: boolean } = {}) =>
  renderWithProviders(
    <ClinicalSummary
      patientId="p1"
      patientName="Juan Dela Cruz"
      timeZone="Asia/Manila"
      startOpen
      readOnly={readOnly}
    />,
    {
      queryClient: createQueryClient({
        onForbidden: () => undefined,
        onClinicLost: () => undefined,
        onTenantMismatch: () => undefined,
      }),
    },
  );
const loaded = () => screen.findByRole('region', { name: 'Allergies' });
async function open(user: ReturnType<typeof userEvent.setup>, button: string) {
  await user.click(await screen.findByRole('button', { name: button }));
  return within(screen.getByRole('dialog', { name: button }));
}
type Dialog = BoundFunctions<typeof queries>;
const save = (user: ReturnType<typeof userEvent.setup>, dialog: Dialog, name: string) =>
  user.click(dialog.getByRole('button', { name }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-17T02:00:00.000Z') });
  vi.spyOn(notify, 'success');
  signIn();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStore.set({ status: 'signed-out' });
});

describe('who may add what', () => {
  it.each([
    ['a doctor', DOCTOR, ['Add allergy', 'Add condition', 'Add medication', 'Add history']],
    ['a nurse', NURSE, ['Add allergy', 'Add medication', 'Add history']],
    ['someone who only reads', ['encounters.read'], []],
  ])('%s', async (_who, permissions, buttons) => {
    signIn(permissions);
    serveSummary();
    render();
    await loaded();
    const shown = screen
      .queryAllByRole('button', { name: /^Add / })
      .map((button) => button.textContent);
    expect(shown).toEqual(buttons);
  });

  it('offers nothing on an archived patient', async () => {
    serveSummary();
    render({ readOnly: true });
    await loaded();
    expect(screen.queryAllByRole('button', { name: /^Add / })).toEqual([]);
    expect(screen.queryByRole('button', { name: 'No known allergies' })).toBeNull();
  });
});

describe('Add allergy', () => {
  it('sends the trimmed fields with a key in the opened clinic, then reads the summary again', async () => {
    const reads = serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    const { container } = render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    expect(await axe(document.body)).toHaveNoViolations();
    await user.type(dialog.getByLabelText('Substance'), '  Penicillin ');
    await user.click(dialog.getByRole('radio', { name: 'Medication' }));
    await user.type(dialog.getByLabelText(/^Reaction/), 'Hives');
    await user.click(dialog.getByRole('radio', { name: 'Severe' }));
    await user.type(
      within(dialog.getByRole('group', { name: /^Onset/ })).getByLabelText('Year'),
      '2012',
    );
    await save(user, dialog, 'Save allergy');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      path: '/allergies',
      body: {
        substance: 'Penicillin',
        category: 'medication',
        reaction: 'Hives',
        severity: 'severe',
        onset: '2012',
      },
      tenant: 'clinic-a',
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => {
      expect(reads()).toBe(2);
    });
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Allergy recorded.');
    expect(screen.getByRole('button', { name: 'Add allergy' })).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('needs a substance and a category, and leaves the severity "not known" unless chosen', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    await save(user, dialog, 'Save allergy');
    expect(dialog.getByLabelText('Substance')).toHaveAccessibleDescription(/Enter the substance\./);
    expect(dialog.getAllByText('Choose a category.').length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
    await user.type(dialog.getByLabelText('Substance'), 'Peanuts');
    await user.click(dialog.getByRole('radio', { name: 'Food' }));
    await save(user, dialog, 'Save allergy');
    await waitFor(() => {
      expect(sent[0]?.body).toEqual({
        substance: 'Peanuts',
        category: 'food',
        severity: 'unknown',
      });
    });
  });

  it('names the entry already on the list', async () => {
    serveSummary({
      answer: () =>
        HttpResponse.json({
          data: summaryAnswer({
            allergyState: 'has_allergies',
            allergies: [allergy('a1', { substance: 'Penicillin' })],
          }),
        }),
    });
    serveCreates(() => refusal(409, 'CONFLICT_UNIQUE'));
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    await user.type(dialog.getByLabelText('Substance'), 'penicillin');
    await user.click(dialog.getByRole('radio', { name: 'Medication' }));
    await save(user, dialog, 'Save allergy');
    expect(await dialog.findByText('Already on the list: Penicillin.')).toBeInTheDocument();
  });

  it('records one entry for a double press, and sends a retry with the same key', async () => {
    serveSummary();
    let fail = true;
    const sent = serveCreates(() => {
      if (!fail) return undefined;
      fail = false;
      return refusal(500, 'INTERNAL_ERROR');
    });
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    await user.type(dialog.getByLabelText('Substance'), 'Latex');
    await user.click(dialog.getByRole('radio', { name: 'Environment' }));
    await save(user, dialog, 'Save allergy');
    expect(await dialog.findByText('Details for support')).toBeInTheDocument();
    await user.dblClick(dialog.getByRole('button', { name: 'Save allergy' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.key).toBe(sent[0]?.key);
  });

  it('puts the API’s complaint under its field, and says an archived patient cannot change', async () => {
    serveSummary();
    let answer = refusal(400, 'VALIDATION_FAILED', [
      { field: 'substance', code: 'TOO_LONG', message: 'x' },
    ]);
    serveCreates(() => answer);
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    await user.type(dialog.getByLabelText('Substance'), 'Latex');
    await user.click(dialog.getByRole('radio', { name: 'Other' }));
    await save(user, dialog, 'Save allergy');
    await waitFor(() => {
      expect(dialog.getByLabelText('Substance')).toHaveAccessibleDescription(/This is too long\./);
    });
    answer = refusal(409, 'PATIENT_ARCHIVED');
    await save(user, dialog, 'Save allergy');
    expect(
      await dialog.findByText('This patient record is archived. Restore it before changing it.'),
    ).toBeInTheDocument();
  });

  it('refuses an onset still to come before sending', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add allergy');
    await user.type(dialog.getByLabelText('Substance'), 'Latex');
    await user.click(dialog.getByRole('radio', { name: 'Other' }));
    await user.type(
      within(dialog.getByRole('group', { name: /^Onset/ })).getByLabelText('Year'),
      '2027',
    );
    await save(user, dialog, 'Save allergy');
    expect(dialog.getAllByText('Choose a date that is not in the future.').length).toBeGreaterThan(
      0,
    );
    expect(sent).toEqual([]);
  });
});

describe('the limits of every text field', () => {
  it.each([
    ['Add allergy', 'Substance', 200],
    ['Add allergy', 'Reaction', 500],
    ['Add allergy', 'Notes', 1000],
    ['Add condition', 'Description', 500],
    ['Add medication', 'Generic name', 200],
    ['Add medication', 'Brand name', 200],
    ['Add medication', 'Strength', 50],
    ['Add medication', 'Instructions', 500],
    ['Add history', 'Description', 500],
    ['Add history', 'Notes', 1000],
  ])('%s: %s takes %i characters and refuses one more', async (button, label, max) => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, button);
    const field = dialog.getByLabelText(new RegExp(`^${label}`));
    await user.click(field);
    await user.paste('x'.repeat(max + 1));
    await save(user, dialog, dialog.getAllByRole('button').at(-1)?.textContent ?? '');
    expect(field).toHaveAccessibleDescription(new RegExp(`At most ${max} characters\\.`));
    expect(sent).toEqual([]);
  });
});

describe('Add condition, Add medication, Add history', () => {
  it('a condition: the ICD-10 format checked, sent in capitals', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add condition');
    await user.type(dialog.getByLabelText('Description'), 'Asthma');
    await user.type(dialog.getByLabelText(/^ICD-10 code/), 'J4');
    await save(user, dialog, 'Save condition');
    expect(dialog.getByLabelText(/^ICD-10 code/)).toHaveAccessibleDescription(
      /Enter a code such as J45\.909 or C4A\.0\./,
    );
    expect(sent).toEqual([]);
    await user.clear(dialog.getByLabelText(/^ICD-10 code/));
    await user.type(dialog.getByLabelText(/^ICD-10 code/), 'j45.909');
    await save(user, dialog, 'Save condition');
    await waitFor(() => {
      expect(sent[0]).toMatchObject({
        path: '/conditions',
        body: { description: 'Asthma', icd10Code: 'J45.909' },
      });
    });
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Condition recorded.');
  });

  it('a condition already on the list is named', async () => {
    serveSummary({
      answer: () =>
        HttpResponse.json({
          data: summaryAnswer({ conditions: [condition('c1', { description: 'Asthma' })] }),
        }),
    });
    serveCreates(() => refusal(409, 'CONFLICT_UNIQUE'));
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add condition');
    await user.type(dialog.getByLabelText('Description'), 'ASTHMA');
    await save(user, dialog, 'Save condition');
    expect(await dialog.findByText('Already on the list: Asthma.')).toBeInTheDocument();
  });

  it('a medication: only what was entered, the start date partial', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add medication');
    await user.type(dialog.getByLabelText('Generic name'), 'Metformin');
    await user.type(dialog.getByLabelText(/^Strength/), '500 mg');
    const started = within(dialog.getByRole('group', { name: /^Started on/ }));
    await user.type(started.getByLabelText('Year'), '2018');
    await user.selectOptions(started.getByLabelText('Month'), 'March');
    await save(user, dialog, 'Save medication');
    await waitFor(() => {
      expect(sent[0]).toMatchObject({
        path: '/medications',
        body: { genericName: 'Metformin', strength: '500 mg', startedOn: '2018-03' },
      });
    });
    expect(Object.keys(sent[0]?.body ?? {})).toEqual(['genericName', 'strength', 'startedOn']);
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Medication recorded.');
  });

  it('history: a relative only for family history', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add history');
    expect(dialog.queryByLabelText(/^Relative/)).toBeNull();
    await user.click(dialog.getByRole('radio', { name: 'Family' }));
    await user.type(dialog.getByLabelText('Description'), 'Diabetes');
    await user.type(dialog.getByLabelText(/^Relative/), 'Mother');
    await user.click(dialog.getByRole('radio', { name: 'Surgery' }));
    expect(dialog.queryByLabelText(/^Relative/)).toBeNull();
    await user.click(dialog.getByRole('radio', { name: 'Family' }));
    await save(user, dialog, 'Save history');
    await waitFor(() => {
      expect(sent[0]).toMatchObject({
        path: '/history-entries',
        body: { category: 'family', description: 'Diabetes', relative: 'Mother' },
      });
    });
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('History recorded.');
  });

  it('history: never sends a relative typed before choosing another category', async () => {
    serveSummary();
    const sent = serveCreates();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await open(user, 'Add history');
    await user.click(dialog.getByRole('radio', { name: 'Family' }));
    await user.type(dialog.getByLabelText(/^Relative/), 'Mother');
    await user.click(dialog.getByRole('radio', { name: 'Social' }));
    await user.type(dialog.getByLabelText('Description'), 'Non-smoker');
    await save(user, dialog, 'Save history');
    await waitFor(() => {
      expect(sent[0]?.body).toEqual({ category: 'social', description: 'Non-smoker' });
    });
  });
});

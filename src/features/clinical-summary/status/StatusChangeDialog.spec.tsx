import { screen, waitFor, within, type BoundFunctions, type queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { notify } from '@/design-system/components/toast.tsx';
import {
  allergy,
  condition,
  historyEntry,
  medication,
  summaryAnswer,
} from '@/test/clinical-summary.ts';
import { server } from '@/test/msw/server.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ClinicalSummary } from '../ClinicalSummary.tsx';

const API = 'http://localhost:3000/api/v1';
const DOCTOR = ['encounters.read', 'encounters.intake', 'encounters.document'];
type Scope = BoundFunctions<typeof queries>;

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

const everything = {
  allergyState: 'has_allergies',
  allergies: [allergy('a1', { substance: 'Penicillin', version: 3 })],
  conditions: [condition('c1', { description: 'Pneumonia', onset: '2024-03', version: 2 })],
  medications: [medication('m1', { genericName: 'Amoxicillin', startedOn: '2024-03-02' })],
  history: [historyEntry('h1', { description: 'Appendectomy' })],
};

/**
 * The summary, its reads kept (each one is logged); `answers` are given in turn, the last one again.
 * With the flag, `withErrors` is answered instead.
 */
function serveSummary({
  answers = [everything],
  withErrors,
}: {
  answers?: Record<string, unknown>[];
  withErrors?: Record<string, unknown>;
} = {}) {
  const reads: URL[] = [];
  server.use(
    http.get(`${API}/patients/p1/clinical-summary`, ({ request }) => {
      const url = new URL(request.url);
      reads.push(url);
      const flagged = url.searchParams.get('includeEnteredInError') === 'true';
      const plain =
        answers[Math.min(reads.filter((read) => !read.search).length, answers.length) - 1];
      return HttpResponse.json({ data: summaryAnswer(flagged ? withErrors : plain) });
    }),
  );
  return reads;
}
/** Every status change, answered with `answer` (200 by default). */
function serveChanges(answer?: () => Response | undefined) {
  const sent: { path: string; body: unknown; tenant: string | null }[] = [];
  server.use(
    http.post(`${API}/patients/p1/:section/:entryId/:change`, async ({ request, params }) => {
      sent.push({
        path: `/${String(params.section)}/${String(params.entryId)}/${String(params.change)}`,
        body: await request.json(),
        tenant: request.headers.get('x-expected-tenant-id'),
      });
      return answer?.() ?? HttpResponse.json({ data: { id: String(params.entryId) } });
    }),
  );
  return sent;
}
const refusal = (status: number, code: string, details: unknown[] = []) =>
  HttpResponse.json(
    { error: { status, code, message: 'x', requestId: 'req-1', details } },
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
async function press(user: ReturnType<typeof userEvent.setup>, name: string): Promise<Scope> {
  await user.click(await screen.findByRole('button', { name }));
  return within(screen.getByRole('dialog'));
}
const save = (user: ReturnType<typeof userEvent.setup>, dialog: Scope) =>
  user.click(dialog.getByRole('button', { name: 'Save' }));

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

describe('taking an allergy off the list', () => {
  it('asks why, sends the version, reads again, and says when allergies are no longer known', async () => {
    const reads = serveSummary({
      answers: [everything, { ...everything, allergyState: 'not_assessed', allergies: [] }],
    });
    const sent = serveChanges();
    const user = userEvent.setup();
    const { container } = render();
    await loaded();
    const dialog = await press(user, 'No longer applies for Penicillin');
    expect(
      screen.getByRole('dialog', { name: 'Mark Penicillin as no longer applying?' }),
    ).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
    await save(user, dialog);
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(/Say why\./);
    await user.click(dialog.getByLabelText('Reason'));
    await user.paste('r'.repeat(501));
    await save(user, dialog);
    expect(dialog.getByLabelText('Reason')).toHaveAccessibleDescription(/At most 500 characters\./);
    expect(sent).toEqual([]);
    await user.clear(dialog.getByLabelText('Reason'));
    await user.type(dialog.getByLabelText('Reason'), '  Outgrown, confirmed by a test ');
    await save(user, dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toEqual([
      {
        path: '/allergies/a1/inactivate',
        body: { version: 3, reason: 'Outgrown, confirmed by a test' },
        tenant: 'clinic-a',
      },
    ]);
    expect(await screen.findByText('Allergies not yet asked')).toBeInTheDocument();
    expect(reads).toHaveLength(2);
    expect(vi.spyOn(notify, 'success')).toHaveBeenCalledWith('Clinical summary updated.');
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('resolving a condition and stopping a medication', () => {
  it('a resolved date may not be before the onset, compared at the coarser precision', async () => {
    serveSummary();
    const sent = serveChanges();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await press(user, 'Resolved for Pneumonia');
    expect(screen.getByRole('dialog', { name: 'Mark Pneumonia as resolved?' })).toBeInTheDocument();
    const when = within(dialog.getByRole('group', { name: /^Resolved on/ }));
    await user.type(when.getByLabelText('Year'), '2024');
    await user.selectOptions(when.getByLabelText('Month'), 'February');
    await save(user, dialog);
    expect(dialog.getAllByText('It cannot be before the onset (Mar 2024).').length).toBeGreaterThan(
      0,
    );
    expect(sent).toEqual([]);
    await user.selectOptions(when.getByLabelText('Month'), '');
    await save(user, dialog);
    await waitFor(() => {
      expect(sent).toEqual([
        {
          path: '/conditions/c1/resolve',
          body: { version: 2, resolvedOn: '2024' },
          tenant: 'clinic-a',
        },
      ]);
    });
  });

  it('a date may be left out', async () => {
    serveSummary();
    const sent = serveChanges();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await press(user, 'Stopped for Amoxicillin');
    await save(user, dialog);
    await waitFor(() => {
      expect(sent[0]).toMatchObject({ path: '/medications/m1/stop', body: { version: 1 } });
    });
  });

  it('puts the API’s complaint about the stopped date under it', async () => {
    serveSummary();
    serveChanges(() =>
      refusal(400, 'VALIDATION_FAILED', [
        { field: 'stoppedOn', code: 'OUT_OF_RANGE', message: 'x' },
      ]),
    );
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await press(user, 'Stopped for Amoxicillin');
    const when = within(dialog.getByRole('group', { name: /^Stopped on/ }));
    await user.type(when.getByLabelText('Year'), '2024');
    await save(user, dialog);
    await waitFor(() => {
      expect(when.getByLabelText('Year')).toHaveAccessibleDescription(
        /This is outside the allowed range\./,
      );
    });
  });
});

describe('entered in error', () => {
  it.each([
    ['Penicillin', '/allergies/a1/entered-in-error', 3],
    ['Pneumonia', '/conditions/c1/entered-in-error', 2],
    ['Amoxicillin', '/medications/m1/entered-in-error', 1],
    ['Appendectomy', '/history-entries/h1/entered-in-error', 1],
  ])('for %s: asks why, then sends the reason and the version', async (name, path, version) => {
    serveSummary();
    const sent = serveChanges();
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await press(user, `Entered in error for ${name}`);
    expect(
      screen.getByRole('dialog', { name: `Mark ${name} as entered in error?` }),
    ).toBeInTheDocument();
    await save(user, dialog);
    expect(dialog.getByLabelText('Why is this entered in error?')).toHaveAccessibleDescription(
      /Say why\./,
    );
    await user.type(dialog.getByLabelText('Why is this entered in error?'), 'Wrong patient');
    await save(user, dialog);
    await waitFor(() => {
      expect(sent).toEqual([
        { path, body: { version, reason: 'Wrong patient' }, tenant: 'clinic-a' },
      ]);
    });
  });
});

describe('when the entry changed meanwhile', () => {
  it.each([
    ['VERSION_CONFLICT', 409],
    ['CONFLICT', 409],
  ])('%s reads the summary again and says why', async (code, status) => {
    const reads = serveSummary();
    serveChanges(() => refusal(status, code));
    const user = userEvent.setup();
    render();
    await loaded();
    const dialog = await press(user, 'Entered in error for Appendectomy');
    await user.type(dialog.getByLabelText('Why is this entered in error?'), 'Wrong patient');
    await save(user, dialog);
    expect(
      await dialog.findByText('This entry changed meanwhile. Check it, then try again.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(reads).toHaveLength(2);
    });
    // Its version is out of date: saving again could only be refused. It is reopened from the list.
    expect(dialog.queryByRole('button', { name: 'Save' })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Back to the summary' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('who may change what', () => {
  const ACTIONS = /^(No longer applies|Resolved|Stopped|Entered in error) for /;

  it('a nurse, someone who only reads, or an archived patient: no change at all', async () => {
    signIn(['encounters.read', 'encounters.intake']);
    serveSummary();
    const first = render();
    await loaded();
    expect(screen.queryAllByRole('button', { name: ACTIONS })).toEqual([]);
    first.unmount();

    signIn();
    serveSummary();
    render({ readOnly: true });
    await loaded();
    expect(screen.queryAllByRole('button', { name: ACTIONS })).toEqual([]);
  });

  it('only "entered in error" once an entry left the list, and nothing once it is in error', async () => {
    serveSummary({
      answers: [
        {
          allergyState: 'not_assessed',
          allergies: [
            allergy('a1', { substance: 'Peanuts', status: 'inactive', statusReason: 'Outgrown' }),
          ],
          conditions: [condition('c1', { description: 'Pneumonia', status: 'resolved' })],
          medications: [medication('m1', { genericName: 'Amoxicillin', status: 'stopped' })],
        },
      ],
    });
    render();
    await loaded();
    expect(
      screen.getAllByRole('button', { name: ACTIONS }).map((button) => button.textContent),
    ).toEqual([
      'Entered in error for Peanuts',
      'Entered in error for Pneumonia',
      'Entered in error for Amoxicillin',
    ]);
  });
});

describe('Show entries entered in error', () => {
  it('reads again with them (another logged read), struck through, with the word and the reason', async () => {
    const reads = serveSummary({
      withErrors: {
        ...everything,
        medications: [
          ...everything.medications,
          medication('m9', {
            genericName: 'Metformin',
            status: 'entered_in_error',
            statusReason: 'Entered for the wrong patient',
          }),
        ],
      },
    });
    const user = userEvent.setup();
    const { container } = render();
    await loaded();
    expect(screen.queryByText('Metformin')).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Show entries entered in error' }));
    const struck = await screen.findByText('Metformin');
    expect(reads.map((read) => read.searchParams.get('includeEnteredInError'))).toEqual([
      null,
      'true',
    ]);
    // The rest stayed on screen while it was read.
    expect(screen.getByRole('region', { name: 'Allergies' })).toBeInTheDocument();
    const entry = struck.closest('li') as HTMLElement;
    expect(struck).toHaveClass('line-through');
    expect(within(entry).getByText('Entered in error')).toBeInTheDocument();
    expect(entry).toHaveTextContent('Reason: Entered for the wrong patient');
    expect(within(entry).queryByRole('button')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { sessionStore } from '@/api/session/session-store.ts';
import { notify, ToastRegion } from '@/design-system/components/toast.tsx';
import { server } from '@/test/msw/server.ts';
import { signatureAnswer, specimenDocument, templateAnswer } from '@/test/prescription-print.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { PrescriptionSettingsPage } from './PrescriptionSettingsPage.tsx';

const API = 'http://localhost:3000/api/v1';
const MAIN = 'b-main';
const ANNEX = 'b-annex';
const errorBody = (status: number, code: string) =>
  HttpResponse.json({ error: { status, code, message: 'x', requestId: 'req-pt' } }, { status });

interface Who {
  permissions: string[];
  own: string | null;
}
const DOCTOR: Who = {
  permissions: ['encounters.sign', 'branches.read', 'directory.read'],
  own: 'pr1',
};
const MANAGER: Who = {
  permissions: ['practitioners.manage', 'branches.read', 'directory.read'],
  own: null,
};

function signIn({ permissions, own }: Who) {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'me@example.com', fullName: 'Me' },
    memberships: [
      {
        tenantId: 'clinic-a',
        tenantName: 'Sunrise Clinic',
        tenantStatus: 'active',
        membershipStatus: 'active',
        roles: [{ key: 'doctor', name: 'Doctor' }],
      },
    ],
    activeTenantId: 'clinic-a',
    permissions,
    platformRole: 'none',
    practitionerProfileId: own,
    membershipId: null,
  });
}
afterEach(() => {
  sessionStore.set({ status: 'signed-out' });
  notify.clear();
});

const profile = {
  id: 'pr1',
  membershipId: 'm1',
  displayName: 'Dr. Dan Doctor, MD',
  specialization: 'Family Medicine',
  prcLicenseNumber: '0000001',
  ptrNumber: 'PTR-1',
  isActive: true,
  schedule: [
    { weekday: 1, startsAt: '09:00', endsAt: '12:00', branchId: MAIN },
    { weekday: 2, startsAt: '13:00', endsAt: '17:00', branchId: ANNEX },
  ],
};
const branch = (id: string, name: string) => ({ id, name, timezone: null, isActive: true });

/** The API as the page uses it: the profile, the branches, the template (PUT replaces it) and the specimen. */
function serve({
  template = templateAnswer(),
  save,
  templateError,
}: {
  template?: Record<string, unknown>;
  save?: () => Response;
  templateError?: () => Response;
} = {}) {
  const state = {
    template,
    puts: [] as Record<string, unknown>[],
    putHeaders: [] as (string | null)[],
    templateReads: 0,
    specimenBranches: [] as (string | null)[],
    signatureReads: 0,
    signatureDeletes: 0,
  };
  server.use(
    http.get(`${API}/practitioners/pr1`, () => HttpResponse.json({ data: profile })),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
    http.get(`${API}/branches`, () =>
      HttpResponse.json({
        data: [branch(MAIN, 'Main'), branch(ANNEX, 'Quezon City Annex')],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      }),
    ),
    http.get(`${API}/practitioners/pr1/prescription-template`, () => {
      state.templateReads += 1;
      return templateError ? templateError() : HttpResponse.json({ data: state.template });
    }),
    http.put(`${API}/practitioners/pr1/prescription-template`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      state.puts.push(body);
      state.putHeaders.push(request.headers.get('X-Expected-Tenant-Id'));
      if (save) return save();
      const { version, ...rest } = body;
      state.template = {
        ...state.template,
        ...rest,
        version: Number(version) + 1,
        updatedAt: '2026-12-17T02:00:00.000Z',
      };
      return HttpResponse.json({ data: state.template });
    }),
    http.get(`${API}/practitioners/pr1/signature`, () => {
      state.signatureReads += 1;
      return HttpResponse.json({ data: signatureAnswer() });
    }),
    http.delete(`${API}/practitioners/pr1/signature`, () => {
      state.signatureDeletes += 1;
      state.template = { ...state.template, hasActiveSignature: false };
      return HttpResponse.json({ data: null });
    }),
    http.get(`${API}/practitioners/pr1/prescription-template/preview`, ({ request }) => {
      state.specimenBranches.push(new URL(request.url).searchParams.get('branchId'));
      return HttpResponse.json({ data: specimenDocument() });
    }),
  );
  return state;
}

async function open(who = DOCTOR, options: Parameters<typeof serve>[0] = {}) {
  signIn(who);
  const state = serve(options);
  const view = renderWithProviders(
    <>
      <PrescriptionSettingsPage profileId="pr1" />
      <ToastRegion />
    </>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Prescription settings' });
  await screen.findByLabelText(/^Footer note/);
  return { state, ...view };
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save settings' }));

describe('PrescriptionSettingsPage: who may open it (P10-55)', () => {
  it.each([
    ['another doctor', { permissions: ['encounters.sign'], own: 'someone-else' }],
    ['a nurse', { permissions: ['encounters.read'], own: null }],
    ['the doctor themselves without the sign permission', { permissions: [], own: 'pr1' }],
  ])('shows "no access" to %s, and asks the API for nothing', async (_who, who) => {
    signIn(who);
    const state = serve();
    renderWithProviders(<PrescriptionSettingsPage profileId="pr1" />);
    expect(await screen.findByRole('heading', { name: /access/i })).toBeInTheDocument();
    expect(state.templateReads).toBe(0);
    expect(state.specimenBranches).toEqual([]);
  });

  it('opens for the doctor themselves and for a person who manages practitioners', async () => {
    await open(DOCTOR);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Prescription settings');
    expect(screen.getByText('Dr. Dan Doctor, MD')).toBeInTheDocument();
  });

  it('opens for a person who manages practitioners, for a doctor who is not themselves', async () => {
    await open(MANAGER);
    expect(screen.getByLabelText(/^Footer note/)).toBeInTheDocument();
  });
});

describe('PrescriptionSettingsPage: the form', () => {
  it('shows the saved template', async () => {
    await open(DOCTOR, {
      template: templateAnswer({
        headerLines: ['Diplomate, PAFP', 'Pediatrics'],
        footerNote: 'Bring this next visit.',
        showClinicHours: true,
        embedSignature: false,
        paperSize: 'a5',
      }),
    });
    expect(screen.getByLabelText('Header line 1')).toHaveValue('Diplomate, PAFP');
    expect(screen.getByLabelText('Header line 2')).toHaveValue('Pediatrics');
    expect(screen.getByLabelText(/^Footer note/)).toHaveValue('Bring this next visit.');
    expect(
      screen.getByRole('checkbox', { name: /Print the doctor’s hours at the branch/ }),
    ).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Leave a line to sign by hand' })).toBeChecked();
    expect(screen.getByLabelText('Paper size')).toHaveValue('a5');
  });

  it('shows the defaults for a doctor with no saved template', async () => {
    await open(DOCTOR, {
      template: templateAnswer({ headerLines: [], footerNote: null, version: 0, updatedAt: null }),
    });
    expect(screen.queryByLabelText(/Header line/)).toBeNull();
    expect(screen.getByRole('radio', { name: 'Place the stored signature' })).toBeChecked();
    expect(screen.getByLabelText('Paper size')).toHaveValue('half_letter');
  });

  it('offers the four papers by their sizes', async () => {
    await open();
    const options = within(screen.getByLabelText('Paper size')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Half letter (5.5 × 8.5 in)',
      'A5 (148 × 210 mm)',
      'Letter (8.5 × 11 in)',
      'A4 (210 × 297 mm)',
    ]);
  });

  it('adds and removes header lines, at most three', async () => {
    await open(DOCTOR, { template: templateAnswer({ headerLines: [] }) });
    for (const number of [1, 2, 3]) {
      await userEvent.click(screen.getByRole('button', { name: 'Add line' }));
      expect(await screen.findByLabelText(`Header line ${String(number)}`)).toHaveFocus();
    }
    expect(screen.queryByRole('button', { name: 'Add line' })).toBeNull();
    expect(screen.getByText('A prescription has at most 3 header lines.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove line 2' }));
    expect(screen.queryByLabelText('Header line 3')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add line' })).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = await open();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('PrescriptionSettingsPage: saving (P10-55)', () => {
  it('sends the whole template with the version that was read, for the clinic it was opened in', async () => {
    const { state } = await open();
    const note = screen.getByLabelText(/^Footer note/);
    await userEvent.clear(note);
    await userEvent.type(note, 'See you in a week.');
    await userEvent.click(screen.getByRole('radio', { name: 'Leave a line to sign by hand' }));
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'letter');
    await userEvent.click(screen.getByRole('checkbox', { name: /Print the doctor’s hours/ }));
    await save();
    await waitFor(() => {
      expect(state.puts).toEqual([
        {
          headerLines: ['Diplomate, Philippine Academy of Family Physicians'],
          footerNote: 'See you in a week.',
          showClinicHours: true,
          embedSignature: false,
          paperSize: 'letter',
          version: 1,
        },
      ]);
    });
    expect(state.putHeaders).toEqual(['clinic-a']);
    expect(await screen.findByText('Prescription settings saved.')).toBeInTheDocument();
  });

  it('creates the first template with version 0', async () => {
    const { state } = await open(DOCTOR, {
      template: templateAnswer({ headerLines: [], footerNote: null, version: 0, updatedAt: null }),
    });
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a4');
    await save();
    await waitFor(() => {
      expect(state.puts).toEqual([
        {
          headerLines: [],
          footerNote: null,
          showClinicHours: false,
          embedSignature: true,
          paperSize: 'a4',
          version: 0,
        },
      ]);
    });
  });

  it('uses the new version for the next save', async () => {
    const { state } = await open();
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a5');
    await save();
    await screen.findByText('Prescription settings saved.');
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a4');
    await save();
    await waitFor(() => {
      expect(state.puts.map((body) => body.version)).toEqual([1, 2]);
    });
  });

  it('sends nothing, and says so, when nothing changed', async () => {
    const { state } = await open();
    await save();
    expect(await screen.findByText('Nothing to change.')).toBeInTheDocument();
    expect(state.puts).toEqual([]);
  });

  it('trims the lines and sends a blank footer note as null', async () => {
    const { state } = await open();
    const line = screen.getByLabelText('Header line 1');
    await userEvent.clear(line);
    await userEvent.type(line, '  Pediatrics  ');
    await userEvent.clear(screen.getByLabelText(/^Footer note/));
    await save();
    await waitFor(() => {
      expect(state.puts[0]).toMatchObject({ headerLines: ['Pediatrics'], footerNote: null });
    });
  });

  it.each([
    ['a blank header line', /^Header line 1$/, ' ', 'Enter the line or remove it.'],
    [
      'a header line over 120 characters',
      /^Header line 1$/,
      'x'.repeat(121),
      'At most 120 characters.',
    ],
    [
      'a footer note over 300 characters',
      /^Footer note/,
      'x'.repeat(301),
      'At most 300 characters.',
    ],
  ])(
    'refuses %s before sending, on its field and in the summary',
    async (_name, label, text, message) => {
      const { state } = await open();
      const field = screen.getByLabelText(label);
      await userEvent.clear(field);
      await userEvent.click(field);
      await userEvent.paste(text);
      await save();
      expect((await screen.findAllByText(message)).length).toBeGreaterThanOrEqual(2);
      expect(state.puts).toEqual([]);
    },
  );

  it('says someone else saved first, keeps what was typed, reads again and saves on the new version', async () => {
    let conflicts = 1;
    const { state } = await open(DOCTOR, {
      save: () => {
        if (conflicts-- > 0) return errorBody(409, 'VERSION_CONFLICT');
        return HttpResponse.json({ data: templateAnswer({ version: 6, paperSize: 'a4' }) });
      },
    });
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a4');
    state.template = templateAnswer({ version: 5, footerNote: 'Someone else’s note' });
    await save();
    expect(await screen.findByText('Someone else saved these settings first.')).toBeInTheDocument();
    expect(screen.getByLabelText('Paper size')).toHaveValue('a4');
    await waitFor(() => {
      expect(state.templateReads).toBe(2);
    });
    await save();
    await waitFor(() => {
      expect(state.puts.map((body) => body.version)).toEqual([1, 5]);
    });
  });

  it('shows another refusal with its request id', async () => {
    await open(DOCTOR, { save: () => errorBody(403, 'NOT_PROFILE_OWNER') });
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a4');
    await save();
    expect(await screen.findByText(/req-pt/)).toBeInTheDocument();
  });
});

describe('PrescriptionSettingsPage: the signature warning (P10-56)', () => {
  const WARNING =
    'Prescriptions cannot be signed until a signature is stored or the hand line is chosen.';

  it('warns while the stored signature is placed and none is stored', async () => {
    await open(DOCTOR, { template: templateAnswer({ hasActiveSignature: false }) });
    expect(screen.getByText(WARNING)).toBeInTheDocument();
  });

  it.each([
    ['a signature is stored', { hasActiveSignature: true }],
    ['the hand line is chosen', { hasActiveSignature: false, embedSignature: false }],
  ])('does not warn when %s', async (_name, over) => {
    await open(DOCTOR, { template: templateAnswer(over) });
    expect(screen.queryByText(WARNING)).toBeNull();
  });

  it('follows what is saved, not what is typed', async () => {
    await open(DOCTOR, { template: templateAnswer({ hasActiveSignature: false }) });
    await userEvent.click(screen.getByRole('radio', { name: 'Leave a line to sign by hand' }));
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(screen.queryByText(WARNING)).toBeNull();
    });
  });
});

describe('PrescriptionSettingsPage: the signature (P10-59, P10-60)', () => {
  it('shows My signature to the doctor themselves, reading it once when the page opens', async () => {
    const { state } = await open(DOCTOR);
    const section = await screen.findByRole('region', { name: 'My signature' });
    expect(
      await within(section).findByRole('img', { name: 'Your stored signature' }),
    ).toBeInTheDocument();
    expect(state.signatureReads).toBe(1);
  });

  it('shows a manager only Remove signature, when one is stored, and never reads it', async () => {
    const { state } = await open(MANAGER);
    const section = await screen.findByRole('region', { name: 'Signature' });
    expect(within(section).getByRole('button', { name: 'Remove signature' })).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /Store|Replace/ })).toBeNull();
    expect(screen.queryByRole('img', { name: 'Your stored signature' })).toBeNull();
    expect(state.signatureReads).toBe(0);
  });

  it('shows a manager nothing about the signature when none is stored', async () => {
    await open(MANAGER, { template: templateAnswer({ hasActiveSignature: false }) });
    expect(screen.queryByRole('region', { name: 'Signature' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'My signature' })).toBeNull();
  });

  it('links the warning to My signature for the doctor themselves', async () => {
    await open(DOCTOR, { template: templateAnswer({ hasActiveSignature: false }) });
    const warning = screen.getByText(
      'Prescriptions cannot be signed until a signature is stored or the hand line is chosen.',
    );
    const box = warning.closest<HTMLElement>('[role="status"]');
    if (!box) throw new Error('no warning box');
    expect(within(box).getByRole('link', { name: 'My signature' })).toHaveAttribute(
      'href',
      '#my-signature',
    );
  });

  it('reads the template again after the signature is removed, so the warning follows', async () => {
    const { state } = await open(DOCTOR);
    const section = await screen.findByRole('region', { name: 'My signature' });
    await userEvent.click(await within(section).findByRole('button', { name: 'Remove signature' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove signature',
      }),
    );
    expect(
      await screen.findByText(
        'Prescriptions cannot be signed until a signature is stored or the hand line is chosen.',
      ),
    ).toBeInTheDocument();
    expect(state.signatureDeletes).toBe(1);
  });
});

describe('PrescriptionSettingsPage: the specimen (P10-57)', () => {
  it('shows the saved settings as a specimen, for the first branch of the doctor', async () => {
    const { state } = await open();
    const sheet = await screen.findByRole('region', { name: 'Prescription sheet' });
    expect(
      within(sheet).getAllByText('SPECIMEN – not a valid prescription').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('The specimen shows the saved settings.')).toBeInTheDocument();
    expect(state.specimenBranches).toEqual([MAIN]);
    const branches = within(screen.getByLabelText('Branch')).getAllByRole('option');
    expect(branches.map((option) => option.textContent)).toEqual(['Main', 'Quezon City Annex']);
  });

  it('reads another specimen when the branch changes', async () => {
    const { state } = await open();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    await userEvent.selectOptions(screen.getByLabelText('Branch'), ANNEX);
    await waitFor(() => {
      expect(state.specimenBranches).toEqual([MAIN, ANNEX]);
    });
  });

  it('reads it again after a save, and not for unsaved changes', async () => {
    const { state } = await open();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    await userEvent.selectOptions(screen.getByLabelText('Paper size'), 'a4');
    expect(state.specimenBranches).toEqual([MAIN]);
    await save();
    await waitFor(() => {
      expect(state.specimenBranches).toEqual([MAIN, MAIN]);
    });
  });

  it('does not keep the specimen once the page is left (it may carry the signature image)', async () => {
    const { unmount } = await open();
    await screen.findByRole('region', { name: 'Prescription sheet' });
    unmount();
    // A new page reads it again: nothing was kept.
    signIn(DOCTOR);
    const state = serve();
    renderWithProviders(<PrescriptionSettingsPage profileId="pr1" />);
    await screen.findByRole('region', { name: 'Prescription sheet' });
    expect(state.specimenBranches).toEqual([MAIN]);
  });
});

describe('PrescriptionSettingsPage: when it cannot be read', () => {
  it('says there is no such practitioner for a 404', async () => {
    signIn(DOCTOR);
    serve({ templateError: () => errorBody(404, 'NOT_FOUND') });
    server.use(http.get(`${API}/practitioners/pr1`, () => errorBody(404, 'NOT_FOUND')));
    renderWithProviders(<PrescriptionSettingsPage profileId="pr1" />);
    expect(
      await screen.findByRole('heading', { name: 'We could not find this practitioner' }),
    ).toBeInTheDocument();
  });

  it('shows the error with Try again for a failure', async () => {
    signIn(DOCTOR);
    const state = serve({ templateError: () => errorBody(500, 'INTERNAL') });
    renderWithProviders(<PrescriptionSettingsPage profileId="pr1" />);
    expect(await screen.findByText(/req-pt/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(state.templateReads).toBe(2);
    });
  });
});

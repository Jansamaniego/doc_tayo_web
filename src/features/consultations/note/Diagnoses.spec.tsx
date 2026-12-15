import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { encounterAnswer } from '@/test/encounters.ts';
import { server } from '@/test/msw/server.ts';

const diagnosis = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  icd10Code: null,
  description: `Diagnosis ${id}`,
  isPrimary: false,
  ...over,
});
const urti = diagnosis('d1', {
  description: 'Acute upper respiratory infection',
  icd10Code: 'J06.9',
  isPrimary: true,
});
const dehydration = diagnosis('d2', { description: 'Dehydration, mild' });
const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({ id: ENCOUNTER_ID, ...over });

interface Sent {
  method: string;
  path: string;
  body: unknown;
  tenant: string | null;
}

/** Every diagnosis write, answered with `answer` (or the record with `after`). */
function serveDiagnosisWrites({
  after = [],
  answer,
}: {
  after?: unknown[];
  answer?: () => Response;
} = {}) {
  const sent: Sent[] = [];
  const reply = async (request: Request, status: number) => {
    sent.push({
      method: request.method,
      path: new URL(request.url).pathname.replace('/api/v1', ''),
      body: request.method === 'DELETE' ? undefined : await request.json(),
      tenant: request.headers.get('x-expected-tenant-id'),
    });
    return (
      answer?.() ??
      HttpResponse.json({ data: record({ version: 2, diagnoses: after }) }, { status })
    );
  };
  server.use(
    http.post(`${API}/encounters/${ENCOUNTER_ID}/diagnoses`, ({ request }) => reply(request, 201)),
    http.patch(`${API}/encounters/${ENCOUNTER_ID}/diagnoses/:id`, ({ request }) =>
      reply(request, 200),
    ),
    http.delete(`${API}/encounters/${ENCOUNTER_ID}/diagnoses/:id`, ({ request }) =>
      reply(request, 200),
    ),
  );
  return sent;
}

/** Seen on screen: the buttons repeat the description for screen readers. */
const visible = { ignore: '.sr-only, script, style' };
const section = () => within(screen.getByRole('region', { name: 'Diagnoses' }));
async function openAdd(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add diagnosis' }));
  return within(screen.getByRole('dialog', { name: 'Add diagnosis' }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signInWith(DOCTOR);
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('Diagnoses: adding', () => {
  it('adds one in the opened clinic, the code in capitals, and shows the answer without a read', async () => {
    const reads = serveConsultation();
    const sent = serveDiagnosisWrites({ after: [urti] });
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    const dialog = await openAdd(user);
    expect(dialog.getByText('Optional. Code search comes later.')).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
    await user.type(dialog.getByLabelText('Description'), 'Acute upper respiratory infection');
    await user.type(dialog.getByLabelText(/ICD-10 code/), 'j06.9');
    await user.click(dialog.getByRole('checkbox', { name: 'Primary diagnosis' }));
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toEqual([
      {
        method: 'POST',
        path: `/encounters/${ENCOUNTER_ID}/diagnoses`,
        body: {
          description: 'Acute upper respiratory infection',
          icd10Code: 'J06.9',
          isPrimary: true,
        },
        tenant: 'clinic-a',
      },
    ]);
    expect(section().getByText('Acute upper respiratory infection', visible)).toBeInTheDocument();
    expect(section().getByText('J06.9', visible)).toBeInTheDocument();
    expect(reads()).toBe(1);
    expect(screen.getByRole('button', { name: 'Add diagnosis' })).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('sends no code when none is given, and A90 as it is', async () => {
    serveConsultation();
    const sent = serveDiagnosisWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    let dialog = await openAdd(user);
    await user.type(dialog.getByLabelText('Description'), 'Dengue fever');
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(sent[0]?.body).toEqual({ description: 'Dengue fever', isPrimary: false });
    });
    dialog = await openAdd(user);
    await user.type(dialog.getByLabelText('Description'), 'Dengue fever');
    await user.type(dialog.getByLabelText(/ICD-10 code/), 'A90');
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(sent[1]?.body).toEqual({
        description: 'Dengue fever',
        icd10Code: 'A90',
        isPrimary: false,
      });
    });
  });

  it.each(['J6', '06.9', 'J06.', 'J06.12345'])(
    'refuses the code %s before sending',
    async (code) => {
      serveConsultation();
      const sent = serveDiagnosisWrites();
      const user = userEvent.setup();
      renderConsultationPage();
      const dialog = await openAdd(user);
      await user.type(dialog.getByLabelText('Description'), 'Something');
      await user.type(dialog.getByLabelText(/ICD-10 code/), code);
      await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
      expect(dialog.getByLabelText(/ICD-10 code/)).toHaveAccessibleDescription(
        /Enter a code such as J06\.9 or A90\./,
      );
      expect(sent).toEqual([]);
    },
  );

  it('needs a description of at most 500 characters', async () => {
    serveConsultation();
    const sent = serveDiagnosisWrites();
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openAdd(user);
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    expect(dialog.getByLabelText('Description')).toHaveAccessibleDescription(
      /Describe the diagnosis\./,
    );
    await user.click(dialog.getByLabelText('Description'));
    await user.paste('a'.repeat(501));
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    expect(dialog.getByLabelText('Description')).toHaveAccessibleDescription(
      /A description can have at most 500 characters\./,
    );
    expect(sent).toEqual([]);
    await user.click(dialog.getByLabelText('Description'));
    await user.keyboard('{End}{Backspace}');
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
  });

  it('puts the API’s complaint about the code under it', async () => {
    serveConsultation();
    serveDiagnosisWrites({
      answer: () =>
        apiRefusal({
          status: 400,
          code: 'VALIDATION_FAILED',
          details: [{ field: 'icd10Code', code: 'INVALID_FORMAT', message: 'Bad.' }],
        }),
    });
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openAdd(user);
    await user.type(dialog.getByLabelText('Description'), 'Something');
    await user.type(dialog.getByLabelText(/ICD-10 code/), 'J06.9');
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(dialog.getByLabelText(/ICD-10 code/)).toHaveAttribute('aria-invalid', 'true');
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('offers no more than 20, and says so when the server counts one more', async () => {
    serveConsultation(
      record({ diagnoses: Array.from({ length: 20 }, (_, index) => diagnosis(`d${index}`)) }),
    );
    const first = renderConsultationPage();
    expect(
      await screen.findByText('A consultation can have at most 20 diagnoses.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add diagnosis' })).not.toBeInTheDocument();
    first.unmount();

    serveConsultation();
    serveDiagnosisWrites({ answer: () => apiRefusal({ status: 409, code: 'CONFLICT' }) });
    const user = userEvent.setup();
    renderConsultationPage();
    const dialog = await openAdd(user);
    await user.type(dialog.getByLabelText('Description'), 'Something');
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    expect(
      await dialog.findByText('A consultation can have at most 20 diagnoses.'),
    ).toBeInTheDocument();
  });
});

describe('Diagnoses: changing', () => {
  it('edits one, sending only what changed (an emptied code as null)', async () => {
    serveConsultation(record({ diagnoses: [urti, dehydration] }));
    const sent = serveDiagnosisWrites({ after: [{ ...urti, icd10Code: null }, dehydration] });
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(
      await screen.findByRole('button', { name: 'Edit Acute upper respiratory infection' }),
    );
    const dialog = within(screen.getByRole('dialog', { name: 'Edit diagnosis' }));
    expect(dialog.getByLabelText('Description')).toHaveValue('Acute upper respiratory infection');
    expect(dialog.getByRole('checkbox', { name: 'Primary diagnosis' })).toBeChecked();
    await user.clear(dialog.getByLabelText(/ICD-10 code/));
    await user.click(dialog.getByRole('button', { name: 'Save diagnosis' }));
    await waitFor(() => {
      expect(sent).toEqual([
        {
          method: 'PATCH',
          path: `/encounters/${ENCOUNTER_ID}/diagnoses/d1`,
          body: { icd10Code: null },
          tenant: 'clinic-a',
        },
      ]);
    });
    expect(section().getAllByText('No code')).toHaveLength(2);
  });

  it('makes another one primary (the flag moves, as the API does)', async () => {
    serveConsultation(record({ diagnoses: [urti, dehydration] }));
    const sent = serveDiagnosisWrites({
      after: [
        { ...dehydration, isPrimary: true },
        { ...urti, isPrimary: false },
      ],
    });
    const user = userEvent.setup();
    renderConsultationPage();
    expect(
      screen.queryByRole('button', { name: 'Make primary for Acute upper respiratory infection' }),
    ).toBeNull();
    await user.click(
      await screen.findByRole('button', { name: 'Make primary for Dehydration, mild' }),
    );
    await waitFor(() => {
      expect(sent[0]).toMatchObject({
        method: 'PATCH',
        path: `/encounters/${ENCOUNTER_ID}/diagnoses/d2`,
        body: { isPrimary: true },
      });
    });
    expect(
      await screen.findByRole('button', {
        name: 'Make primary for Acute upper respiratory infection',
      }),
    ).toBeInTheDocument();
  });

  it('removes one after asking', async () => {
    serveConsultation(record({ diagnoses: [urti, dehydration] }));
    const sent = serveDiagnosisWrites({ after: [urti] });
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await screen.findByRole('button', { name: 'Remove Dehydration, mild' }));
    const confirm = within(screen.getByRole('alertdialog', { name: 'Remove Dehydration, mild?' }));
    await user.click(confirm.getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(sent).toMatchObject([
        { method: 'DELETE', path: `/encounters/${ENCOUNTER_ID}/diagnoses/d2` },
      ]);
    });
    await waitFor(() => {
      expect(section().queryByText('Dehydration, mild', visible)).not.toBeInTheDocument();
    });
  });

  it('says why a change failed, and keeps the list', async () => {
    serveConsultation(record({ diagnoses: [urti, dehydration] }));
    serveDiagnosisWrites({ answer: () => apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }) });
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(
      await screen.findByRole('button', { name: 'Make primary for Dehydration, mild' }),
    );
    expect(await screen.findByText(/The diagnoses were not changed/)).toBeInTheDocument();
    expect(section().getByText('Dehydration, mild', visible)).toBeInTheDocument();
  });

  it('offers no changes to a nurse, or once signed', async () => {
    signInWith();
    serveConsultation(record({ diagnoses: [urti] }));
    const first = renderConsultationPage();
    await screen.findByText('Acute upper respiratory infection');
    expect(section().queryByRole('button')).toBeNull();
    first.unmount();

    signInWith(DOCTOR);
    serveConsultation(record({ status: 'finalized', diagnoses: [urti] }));
    renderConsultationPage();
    await screen.findByText('Acute upper respiratory infection');
    expect(section().queryByRole('button')).toBeNull();
  });
});

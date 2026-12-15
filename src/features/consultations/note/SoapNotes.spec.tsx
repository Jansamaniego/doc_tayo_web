import { I18nProvider } from '@lingui/react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { i18n } from '@/i18n/index.ts';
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

import { ConsultationPage } from '../record/ConsultationPage.tsx';

const record = (over: Record<string, unknown> = {}) =>
  encounterAnswer({
    id: ENCOUNTER_ID,
    chiefComplaint: 'Cough',
    subjective: 'Dry cough for three days.',
    objective: null,
    assessment: null,
    plan: 'Rest.',
    ...over,
  });

/** Answers each save with `answer`, keeping what was sent. */
function serveSaves(answer: (body: Record<string, unknown>) => Response | Promise<Response>) {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.patch(`${API}/encounters/${ENCOUNTER_ID}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return answer(body);
    }),
  );
  return sent;
}
const savedAs =
  (base: Record<string, unknown> = {}) =>
  ({ version, ...changes }: Record<string, unknown>) =>
    HttpResponse.json({ data: record({ ...base, ...changes, version: Number(version) + 1 }) });

const note = (name: string) => screen.findByRole('textbox', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-07T02:00:00.000Z') });
  signInWith(DOCTOR);
});
afterEach(() => {
  vi.useRealTimers();
  sessionStore.set({ status: 'signed-out' });
});

describe('SoapNotes: the doctor’s note', () => {
  it('shows the four notes as fields, and saves each on its own with only what changed', async () => {
    const reads = serveConsultation(record());
    const sent = serveSaves(savedAs());
    const user = userEvent.setup();
    const { container } = renderConsultationPage();
    expect(await note('Subjective')).toHaveValue('Dry cough for three days.');
    expect(await note('Objective')).toHaveValue('');
    expect(await note('Plan')).toHaveValue('Rest.');
    await user.type(await note('Assessment'), 'Viral infection.');
    await user.tab();
    await waitFor(() => {
      expect(sent).toEqual([{ version: 1, assessment: 'Viral infection.' }]);
    });
    await user.type(await note('Objective'), 'Clear lungs.');
    await user.tab();
    await waitFor(() => {
      expect(sent[1]).toEqual({ version: 2, objective: 'Clear lungs.' });
    });
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('saves the text exactly as typed, spaces and blank lines included', async () => {
    serveConsultation(record({ plan: null }));
    const sent = serveSaves(savedAs());
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await note('Plan'));
    await user.paste('  Line one\n\n    indented  ');
    await user.tab();
    await waitFor(() => {
      expect(sent[0]).toEqual({ version: 1, plan: '  Line one\n\n    indented  ' });
    });
  });

  it('takes 20 000 characters and no more, and counts only near the limit', async () => {
    serveConsultation(record({ plan: null }));
    const sent = serveSaves(savedAs());
    const user = userEvent.setup();
    renderConsultationPage();
    await user.click(await note('Plan'));
    expect(screen.queryByText(/of 20000 characters/)).not.toBeInTheDocument();
    await user.paste('a'.repeat(20_001));
    await user.tab();
    await waitFor(() => {
      expect(sent[0]?.plan).toBe('a'.repeat(20_000));
    });
    expect(screen.getByText('20000 of 20000 characters')).toBeInTheDocument();
  });

  it('is text for a nurse, and on a signed record', async () => {
    signInWith();
    serveConsultation(record());
    const first = renderConsultationPage();
    await screen.findByText('Dry cough for three days.');
    expect(screen.queryByRole('textbox', { name: 'Subjective' })).not.toBeInTheDocument();
    first.unmount();

    signInWith(DOCTOR);
    serveConsultation(record({ status: 'finalized' }));
    renderConsultationPage();
    await screen.findByText('Dry cough for three days.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('“someone else saved first”: the notes I did not touch take the newer text, mine keeps my text', async () => {
    const reads = serveConsultation(
      record(),
      record({ subjective: 'Cough and fever since Monday.', plan: 'Rest and fluids.', version: 4 }),
    );
    let first = true;
    const sent = serveSaves((body) => {
      if (first) {
        first = false;
        return apiRefusal({ status: 409, code: 'VERSION_CONFLICT' });
      }
      return savedAs({ subjective: 'Cough and fever since Monday.' })(body);
    });
    const user = userEvent.setup();
    renderConsultationPage();
    const plan = await note('Plan');
    await user.clear(plan);
    await user.type(plan, 'Paracetamol.');
    await user.tab();
    const alert = await screen.findByRole('alert', { name: /Someone else changed/ });
    expect(
      within(alert).getByText(
        /Subjective: Dry cough for three days\. → Cough and fever since Monday\./,
      ),
    ).toBeInTheDocument();
    const planLine = within(alert).getByText(/Plan: Rest\. → Rest and fluids\./);
    expect(planLine).toHaveTextContent('You also changed this');
    expect(await note('Subjective')).toHaveValue('Cough and fever since Monday.');
    expect(await note('Plan')).toHaveValue('Paracetamol.');
    expect(reads()).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Save again' }));
    await waitFor(() => {
      expect(sent[1]).toEqual({ version: 4, plan: 'Paracetamol.' });
    });
  });

  it('signed meanwhile: stops saving, shows it read-only and keeps every unsaved note to copy', async () => {
    const reads = serveConsultation(
      record(),
      record({
        status: 'finalized',
        version: 5,
        finalizedAt: '2026-12-07T01:59:00.000Z',
        finalizedBy: { membershipId: 'm1', fullName: 'Dr. Dan Doctor' },
      }),
    );
    let answer: (response: Response) => void = () => undefined;
    const sent = serveSaves(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const user = userEvent.setup();
    renderConsultationPage();
    const objective = await note('Objective');
    await user.type(objective, 'Clear lungs.');
    await user.tab();
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    // Typed into the next note while the first save is out.
    await user.type(await note('Assessment'), 'Viral infection.');
    await act(async () => {
      answer(apiRefusal({ status: 409, code: 'RECORD_FINALIZED' }));
      await Promise.resolve();
    });
    const box = await screen.findByRole('region', {
      name: 'Not saved: this consultation was signed or voided',
    });
    expect(within(box).getByText('Clear lungs.')).toBeInTheDocument();
    expect(within(box).getByText('Viral infection.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(reads()).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(1);
  });
});

describe('SoapNotes: leaving the page', () => {
  function renderInRouter() {
    const root = createRootRoute({ component: Outlet });
    const page = createRoute({
      getParentRoute: () => root,
      path: '/',
      component: () => <ConsultationPage encounterId={ENCOUNTER_ID} />,
    });
    const other = createRoute({
      getParentRoute: () => root,
      path: '/other',
      component: () => <h1>Elsewhere</h1>,
    });
    const router = createRouter({
      routeTree: root.addChildren([page, other]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider
          client={createQueryClient({
            onForbidden: () => undefined,
            onClinicLost: () => undefined,
            onTenantMismatch: () => undefined,
          })}
        >
          <RouterProvider router={router as never} />
        </QueryClientProvider>
      </I18nProvider>,
    );
    return () => router.navigate({ to: '/other' as never });
  }

  it('waits for the note being typed to save, then leaves without asking', async () => {
    serveConsultation(record());
    const sent = serveSaves(savedAs());
    const user = userEvent.setup();
    const leave = renderInRouter();
    await user.type(await note('Assessment'), 'Viral infection.');
    await act(async () => {
      await leave();
    });
    expect(await screen.findByRole('heading', { name: 'Elsewhere' })).toBeInTheDocument();
    expect(sent).toEqual([{ version: 1, assessment: 'Viral infection.' }]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks first when the note could not be saved', async () => {
    serveConsultation(record());
    serveSaves(() => apiRefusal({ status: 500, code: 'INTERNAL_ERROR' }));
    const user = userEvent.setup();
    const leave = renderInRouter();
    await user.type(await note('Assessment'), 'Viral infection.');
    void act(() => leave());
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Leave without saving?');
  });
});

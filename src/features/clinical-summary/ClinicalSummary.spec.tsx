import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import {
  allergy,
  condition,
  historyEntry,
  medication,
  serveSummary,
  summaryAnswer,
} from '@/test/clinical-summary.ts';
import { renderWithProviders } from '@/test/render.tsx';

import { ClinicalSummary } from './ClinicalSummary.tsx';

function signIn(permissions = ['encounters.read']) {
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
const answer = (over: Record<string, unknown>) => () =>
  HttpResponse.json({ data: summaryAnswer(over) });
const render = ({ startOpen = false }: { startOpen?: boolean } = {}) =>
  renderWithProviders(
    <ClinicalSummary
      patientId="p1"
      patientName="Juan Dela Cruz"
      timeZone="Asia/Manila"
      startOpen={startOpen}
    />,
    {
      queryClient: createQueryClient({
        onForbidden: () => undefined,
        onClinicLost: () => undefined,
        onTenantMismatch: () => undefined,
      }),
    },
  );
const part = (name: string) => within(screen.getByRole('region', { name }));
const loaded = () => screen.findByRole('region', { name: 'Allergies' });
const MORE = /^Show conditions, medications and history/;

beforeEach(() => {
  signIn();
});
afterEach(() => {
  focusManager.setFocused(undefined);
  sessionStore.set({ status: 'signed-out' });
});

describe('ClinicalSummary: allergies first, in three states that never look alike', () => {
  it('not asked yet: says so and prompts, never "none", even with an empty list', async () => {
    const reads = serveSummary();
    const { container } = render();
    await loaded();
    expect(screen.getByRole('heading', { level: 2, name: 'Clinical summary' })).toBeInTheDocument();
    expect(part('Allergies').getByText('Allergies not yet asked')).toBeInTheDocument();
    expect(
      part('Allergies').getByText('Ask the patient and record what they say.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No known allergies|None recorded/)).not.toBeInTheDocument();
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('no known allergies: confirmed on a date in the clinic’s zone', async () => {
    serveSummary({
      answer: answer({
        allergyState: 'no_known_allergies',
        // 1:00 AM on 15 December in Manila; 14 December in New York.
        noKnownAllergiesAt: '2026-12-14T17:00:00.000Z',
      }),
    });
    render();
    await loaded();
    expect(
      part('Allergies').getByText('No known allergies (confirmed Dec 15, 2026)'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Allergies not yet asked')).not.toBeInTheDocument();
  });

  it('has allergies: the list in the API’s order, severe ones marked with a word, moved ones to review', async () => {
    serveSummary({
      answer: answer({
        allergyState: 'has_allergies',
        allergies: [
          allergy('a1', {
            substance: 'Penicillin',
            severity: 'severe',
            reaction: 'Anaphylaxis',
            onset: '2012',
          }),
          allergy('a2', {
            substance: 'Shellfish; NKA?',
            category: 'other',
            notes: 'Moved from the patient record; not yet reviewed by a clinician',
          }),
          allergy('a3', {
            substance: 'Sulfonamides',
            severity: 'moderate',
            category: 'medication',
          }),
          allergy('a4', {
            substance: 'Peanuts',
            category: 'food',
            severity: 'mild',
            status: 'inactive',
            statusReason: 'Outgrown, confirmed by a test',
          }),
        ],
      }),
    });
    const { container } = render();
    await loaded();
    const items = part('Allergies').getAllByRole('listitem');
    expect(items.map((item) => within(item).getAllByText(/./)[0]?.textContent)).toEqual([
      'Penicillin',
      'Shellfish; NKA?',
      'Sulfonamides',
      'Peanuts',
    ]);
    const [severe, moved, moderate, inactive] = items as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    expect(within(severe).getByText('Severe')).toBeInTheDocument();
    expect(severe).toHaveTextContent('Reaction: Anaphylaxis');
    expect(severe).toHaveTextContent('Since 2012');
    expect(severe).toHaveTextContent('Medication');
    expect(severe).toHaveTextContent('Recorded by Dr. Dan Doctor, Dec 15, 2026');
    expect(within(moved).getByText('Needs review')).toBeInTheDocument();
    expect(moved).toHaveTextContent(
      'Moved from the old allergies field. Check it with the patient, then mark it entered in error and record it properly.',
    );
    expect(moved).toHaveTextContent('Severity not known');
    expect(within(moderate).getByText('Moderate')).toBeInTheDocument();
    expect(within(inactive).getByText('No longer applies')).toBeInTheDocument();
    expect(inactive).toHaveTextContent('Outgrown, confirmed by a test');
    expect(screen.queryByText('Allergies not yet asked')).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('ClinicalSummary: conditions, medications and history', () => {
  const full = answer({
    conditions: [
      condition('c1', {
        description: 'Type 2 diabetes mellitus',
        icd10Code: 'E11.9',
        onset: '2018-03',
      }),
      condition('c2', {
        description: 'Pneumonia',
        status: 'resolved',
        onset: '2024-01',
        resolvedOn: '2024-02-10',
      }),
    ],
    medications: [
      medication('m1', {
        genericName: 'Metformin',
        brandName: 'Glucophage',
        strength: '500 mg',
        instructions: '1 tablet twice a day with meals',
        startedOn: '2018-03',
      }),
      medication('m2', { genericName: 'Amoxicillin', status: 'stopped', stoppedOn: '2024' }),
    ],
    history: [
      historyEntry('h1', { description: 'Appendectomy', occurredOn: '2010' }),
      historyEntry('h2', { category: 'family', description: 'Diabetes', relative: 'Mother' }),
      historyEntry('h3', { category: 'social', description: 'Non-smoker' }),
    ],
  });

  it('sit behind one button with their count, and open in place', async () => {
    serveSummary({ answer: full });
    const user = userEvent.setup();
    const { container } = render();
    await loaded();
    expect(screen.queryByRole('region', { name: 'Conditions' })).not.toBeInTheDocument();
    const more = screen.getByRole('button', { name: MORE });
    expect(more).toHaveTextContent('Show conditions, medications and history (7)');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    expect(
      screen.getByRole('button', { name: 'Hide conditions, medications and history' }),
    ).toHaveAttribute('aria-expanded', 'true');

    const [diabetes, pneumonia] = part('Conditions').getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
    ];
    expect(diabetes).toHaveTextContent('Type 2 diabetes mellitus (E11.9)');
    expect(diabetes).toHaveTextContent('Active');
    expect(diabetes).toHaveTextContent('Since Mar 2018');
    expect(pneumonia).toHaveTextContent('Resolved Feb 10, 2024');

    const [metformin, amoxicillin] = part('Medications').getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
    ];
    expect(metformin).toHaveTextContent('Metformin (Glucophage) 500 mg');
    expect(metformin).toHaveTextContent('1 tablet twice a day with meals');
    expect(metformin).toHaveTextContent('Current');
    expect(metformin).toHaveTextContent('Started Mar 2018');
    expect(amoxicillin).toHaveTextContent('Stopped 2024');

    const history = part('History').getAllByRole('listitem');
    expect(history[0]).toHaveTextContent('Surgery');
    expect(history[0]).toHaveTextContent('Appendectomy');
    expect(history[0]).toHaveTextContent('2010');
    expect(history[1]).toHaveTextContent('Family');
    expect(history[1]).toHaveTextContent('Relative: Mother');
    expect(history[2]).toHaveTextContent('Social');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('can start open (the patient page on a wide screen)', async () => {
    serveSummary({ answer: full });
    render({ startOpen: true });
    await loaded();
    expect(screen.getByRole('region', { name: 'Conditions' })).toBeInTheDocument();
  });

  it('say when each is empty', async () => {
    serveSummary();
    render({ startOpen: true });
    await loaded();
    expect(part('Conditions').getByText('No conditions recorded')).toBeInTheDocument();
    expect(part('Medications').getByText('No medications recorded')).toBeInTheDocument();
    expect(part('History').getByText('No history recorded')).toBeInTheDocument();
  });
});

describe('ClinicalSummary: reading', () => {
  it('is not read again when the window regains focus', async () => {
    const reads = serveSummary();
    render();
    await loaded();
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
  });

  it('says it could not be loaded, shows nothing of it, and reads again only when asked', async () => {
    let fail = true;
    const reads = serveSummary({
      answer: () =>
        fail
          ? HttpResponse.json(
              { error: { status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'req-9' } },
              { status: 500 },
            )
          : HttpResponse.json({ data: summaryAnswer() }),
    });
    const user = userEvent.setup();
    const { container } = render();
    expect(
      await screen.findByText('The clinical summary could not be loaded.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Details for support')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Allergies' })).not.toBeInTheDocument();
    expect(screen.queryByText('Allergies not yet asked')).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reads()).toBe(1);
    expect(await axe(container)).toHaveNoViolations();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await loaded();
    expect(reads()).toBe(2);
  });

  it('shows nothing and asks nothing without encounters.read', async () => {
    signIn(['patients.read']);
    // An unexpected request fails the spec.
    const { container } = render();
    await waitFor(() => {
      expect(container).toBeEmptyDOMElement();
    });
  });
});

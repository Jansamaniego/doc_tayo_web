import { http, HttpResponse } from 'msw';

import { API, ENCOUNTER_ID } from './consultation-page.tsx';
import { encounterAnswer } from './encounters.ts';
import { server } from './msw/server.ts';

const MAIN = 'a0000000-0000-4000-8000-000000000001';
const HAWAII = 'a0000000-0000-4000-8000-000000000002';
export const PAST_ID = 'en2';

/** One row of the patient's history: a signed visit on 3 November 2026, 9:05 AM in Manila. */
export function historyRow(over: Record<string, unknown> = {}) {
  return {
    id: PAST_ID,
    status: 'finalized',
    startedAt: '2026-11-03T01:05:00.000Z',
    finalizedAt: '2026-11-03T02:00:00.000Z',
    branch: { id: MAIN, name: 'Main' },
    practitioner: { membershipId: 'm2', profileId: 'p2', displayName: 'Dr. Ben Lim' },
    chiefComplaint: 'Sore throat',
    diagnoses: [{ icd10Code: 'J02.9', description: 'Acute pharyngitis', isPrimary: true }],
    amendmentCount: 1,
    ...over,
  };
}

/** The open consultation as the history lists it. */
export const currentRow = () =>
  historyRow({
    id: ENCOUNTER_ID,
    status: 'draft',
    startedAt: '2026-12-07T01:05:00.000Z',
    finalizedAt: null,
    chiefComplaint: 'Cough',
    diagnoses: [],
    amendmentCount: 0,
  });

/** The whole record of the past visit. */
export function pastRecord(over: Record<string, unknown> = {}) {
  return encounterAnswer({
    id: PAST_ID,
    status: 'finalized',
    startedAt: '2026-11-03T01:05:00.000Z',
    finalizedAt: '2026-11-03T02:00:00.000Z',
    finalizedBy: { membershipId: 'm2', fullName: 'Dr. Ben Lim' },
    practitioner: { membershipId: 'm2', profileId: 'p2', displayName: 'Dr. Ben Lim' },
    chiefComplaint: 'Sore throat',
    subjective: 'Pain on swallowing.',
    objective: 'Red pharynx.',
    assessment: 'Pharyngitis.',
    plan: 'Fluids.',
    diagnoses: [
      { id: 'd9', icd10Code: 'J02.9', description: 'Acute pharyngitis', isPrimary: true },
    ],
    amendments: [
      {
        id: 'a9',
        text: 'Also had fever.',
        reason: 'Patient added it',
        author: { membershipId: 'm2', fullName: 'Dr. Ben Lim' },
        createdAt: '2026-11-03T03:00:00.000Z',
      },
    ],
    ...over,
  });
}

/**
 * The patient's history (`rows`, `total` in all) and the branch list. Every history request is kept:
 * each one is written to the clinic's audit log.
 */
export function serveHistory({
  rows = [currentRow(), historyRow()],
  total = rows.length,
}: { rows?: unknown[]; total?: number } = {}): URL[] {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/patients/p1/encounters`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = Number(url.searchParams.get('page') ?? '1');
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      return HttpResponse.json({
        data: rows,
        meta: { page, pageSize, totalItems: total, totalPages: Math.ceil(total / pageSize) },
      });
    }),
    http.get(`${API}/branches`, () =>
      HttpResponse.json({
        data: [
          { id: MAIN, name: 'Main', timezone: null, isActive: true },
          { id: HAWAII, name: 'Hawaii', timezone: 'Pacific/Honolulu', isActive: false },
        ],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      }),
    ),
  );
  return requests;
}

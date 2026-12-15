import { http, HttpResponse } from 'msw';

import { createQueryClient } from '@/app/query-client.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { ConsultationPage } from '@/features/consultations/record/ConsultationPage.tsx';

import { encounterAnswer } from './encounters.ts';
import { server } from './msw/server.ts';
import { renderWithProviders } from './render.tsx';

export const API = 'http://localhost:3000/api/v1';
export const ENCOUNTER_ID = 'en1';
const MAIN = 'a0000000-0000-4000-8000-000000000001';

/** A doctor: everything a consultation offers. */
export const DOCTOR = [
  'encounters.read',
  'encounters.intake',
  'encounters.document',
  'encounters.sign',
  'patients.read',
  'directory.read',
];

/** A nurse by default: reads and does intake, never writes the notes. */
export function signInWith(
  permissions: string[] = ['encounters.read', 'encounters.intake', 'patients.read'],
) {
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

/** The doctor the consultation belongs to (`m1` in `encounterAnswer`): the only one who can sign it. */
export function signInAsItsPractitioner() {
  sessionStore.set({
    status: 'signed-in',
    user: { id: 'me', email: 'dan@example.com', fullName: 'Dan Doctor' },
    memberships: [],
    activeTenantId: 'clinic-a',
    permissions: DOCTOR,
    platformRole: 'none',
    practitionerProfileId: 'pr1',
    membershipId: 'm1',
  });
}

/**
 * Serves the consultation (each read is counted: every one is logged by the server), its patient,
 * its branch (Main, in the clinic's zone) and the clinic (Manila). `records` answers the reads in
 * turn, the last one again for any read after it.
 */
export function serveConsultation(...records: ReturnType<typeof encounterAnswer>[]): () => number {
  const answers = records.length > 0 ? records : [encounterAnswer({ id: ENCOUNTER_ID })];
  let reads = 0;
  server.use(
    http.get(`${API}/encounters/${ENCOUNTER_ID}`, () => {
      const record = answers[Math.min(reads, answers.length - 1)];
      reads += 1;
      return HttpResponse.json({ data: record });
    }),
    http.get(`${API}/patients/p1`, () =>
      HttpResponse.json({
        data: {
          id: 'p1',
          patientNumber: 'P-000001',
          firstName: 'Juan',
          middleName: null,
          lastName: 'Dela Cruz',
          suffix: null,
          allergies: 'Penicillin',
          archivedAt: null,
        },
      }),
    ),
    http.get(`${API}/branches/${MAIN}`, () =>
      HttpResponse.json({ data: { id: MAIN, name: 'Main', timezone: null, isActive: true } }),
    ),
    http.get(`${API}/tenant`, () => HttpResponse.json({ data: { timezone: 'Asia/Manila' } })),
  );
  return () => reads;
}

/** A refusal as the API sends it. */
export function apiRefusal({
  status,
  code,
  details = [],
}: {
  status: number;
  code: string;
  details?: { field: string; code: string; message: string }[];
}) {
  return HttpResponse.json(
    { error: { status, code, message: 'Refused.', requestId: 'req-1', details } },
    { status },
  );
}

export function renderConsultationPage() {
  return renderWithProviders(<ConsultationPage encounterId={ENCOUNTER_ID} />, {
    queryClient: createQueryClient({
      onForbidden: () => undefined,
      onClinicLost: () => undefined,
      onTenantMismatch: () => undefined,
    }),
  });
}

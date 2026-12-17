import { http, HttpResponse } from 'msw';

import { server } from './msw/server.ts';

const API = 'http://localhost:3000/api/v1';
const doctor = { membershipId: 'm1', fullName: 'Dr. Dan Doctor' };
// 9:00 AM on 15 December in Manila; still 14 December in New York (the runner).
const RECORDED = '2026-12-15T01:00:00.000Z';

const entry = (id: string) => ({
  id,
  statusReason: null,
  version: 1,
  recordedBy: doctor,
  createdAt: RECORDED,
  updatedAt: RECORDED,
});

export const allergy = (id: string, over: Record<string, unknown> = {}) => ({
  ...entry(id),
  substance: 'Penicillin',
  category: 'medication',
  reaction: null,
  severity: 'unknown',
  onset: null,
  notes: null,
  status: 'active',
  ...over,
});
export const condition = (id: string, over: Record<string, unknown> = {}) => ({
  ...entry(id),
  description: 'Asthma',
  icd10Code: null,
  onset: null,
  notes: null,
  status: 'active',
  resolvedOn: null,
  ...over,
});
export const medication = (id: string, over: Record<string, unknown> = {}) => ({
  ...entry(id),
  genericName: 'Salbutamol',
  brandName: null,
  strength: null,
  instructions: null,
  startedOn: null,
  notes: null,
  status: 'current',
  stoppedOn: null,
  ...over,
});
export const historyEntry = (id: string, over: Record<string, unknown> = {}) => ({
  ...entry(id),
  category: 'surgery',
  description: 'Appendectomy',
  relative: null,
  occurredOn: null,
  notes: null,
  status: 'recorded',
  ...over,
});

/** A clinical summary as the API answers it: nothing recorded, allergies never asked. */
export function summaryAnswer(over: Record<string, unknown> = {}) {
  return {
    patientId: 'p1',
    allergyState: 'not_assessed',
    noKnownAllergiesAt: null,
    allergies: [],
    conditions: [],
    medications: [],
    history: [],
    ...over,
  };
}

/** Serves a patient's summary, counting the reads (each one is logged by the server). */
export function serveSummary({
  patientId = 'p1',
  answer = () => HttpResponse.json({ data: summaryAnswer({ patientId }) }),
}: {
  patientId?: string;
  answer?: () => Response;
} = {}): () => number {
  let reads = 0;
  server.use(
    http.get(`${API}/patients/${patientId}/clinical-summary`, () => {
      reads += 1;
      return answer();
    }),
  );
  return () => reads;
}

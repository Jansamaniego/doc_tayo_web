import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

type Schemas = components['schemas'];
export type ClinicalSummary = Schemas['ClinicalSummaryResponse'];
export type Allergy = Schemas['AllergyResponse'];
export type Condition = Schemas['ConditionResponse'];
export type Medication = Schemas['MedicationResponse'];
export type HistoryEntry = Schemas['HistoryEntryResponse'];

const summaryKey = ({ tenantId, patientId }: { tenantId: string | null; patientId: string }) => [
  tenantId,
  'clinical-summary',
  patientId,
];

/**
 * A patient's clinical summary. Every read is written to the clinic's audit log, so it is read only
 * when a screen or section opens it (plans/10-consultations.md, P10-34): never again on focus or by a
 * second screen, never retried by itself (a `500` may mean the log could not be written), never kept.
 */
export function useClinicalSummary({
  patientId,
  includeEnteredInError = false,
  enabled = true,
}: {
  patientId: string;
  /** Also the entries marked entered in error (another logged read). */
  includeEnteredInError?: boolean;
  /** False until the section is open, or for someone without `encounters.read`. */
  enabled?: boolean;
}) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [...summaryKey({ tenantId, patientId }), { includeEnteredInError }],
    enabled: enabled && tenantId !== null,
    // Showing or hiding the entries in error keeps this patient's summary on screen while it is read;
    // another patient's or clinic's never stands in.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[0] === tenantId && previousQuery.queryKey[2] === patientId
        ? previous
        : undefined,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/patients/{patientId}/clinical-summary', {
        params: {
          path: { patientId },
          query: includeEnteredInError ? { includeEnteredInError: true } : {},
        },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}

/**
 * After a write the summary is read again (one logged read the write caused) instead of putting the
 * answer in place: the API computes the order and the allergy state (the guide, part C).
 */
function useReadAgain() {
  const queryClient = useQueryClient();
  return (_answer: unknown, { tenantId, patientId }: { tenantId: string; patientId: string }) =>
    queryClient.invalidateQueries({ queryKey: summaryKey({ tenantId, patientId }) });
}

interface ForPatient {
  patientId: string;
  /** The clinic the screen was opened in. */
  tenantId: string;
}

/** One new entry, of one section. */
export type NewEntry =
  | { section: 'allergies'; body: Schemas['RecordAllergyDto'] }
  | { section: 'conditions'; body: Schemas['RecordConditionDto'] }
  | { section: 'medications'; body: Schemas['RecordMedicationDto'] }
  | { section: 'history'; body: Schemas['RecordHistoryEntryDto'] };

/** Records an entry; the key makes a repeat harmless. */
export function useRecordEntry() {
  const readAgain = useReadAgain();
  return useMutation({
    // The variables are clinical text: not kept once the screen is gone.
    gcTime: 0,
    mutationFn: async ({
      patientId,
      tenantId,
      idempotencyKey,
      entry,
    }: ForPatient & { idempotencyKey: string; entry: NewEntry }) => {
      const client = getApiClient();
      const options = {
        params: { path: { patientId } },
        headers: requestHeaders({ tenantId, idempotencyKey }),
      };
      const result =
        entry.section === 'allergies'
          ? await client.POST('/api/v1/patients/{patientId}/allergies', {
              ...options,
              body: entry.body,
            })
          : entry.section === 'conditions'
            ? await client.POST('/api/v1/patients/{patientId}/conditions', {
                ...options,
                body: entry.body,
              })
            : entry.section === 'medications'
              ? await client.POST('/api/v1/patients/{patientId}/medications', {
                  ...options,
                  body: entry.body,
                })
              : await client.POST('/api/v1/patients/{patientId}/history-entries', {
                  ...options,
                  body: entry.body,
                });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: readAgain,
  });
}

/** A clinician confirms the patient has no known allergies (again moves the time). */
export function useConfirmNoKnownAllergies() {
  const readAgain = useReadAgain();
  return useMutation({
    mutationFn: async ({ patientId, tenantId }: ForPatient) => {
      const result = await getApiClient().POST('/api/v1/patients/{patientId}/allergies/no-known', {
        params: { path: { patientId } },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: readAgain,
  });
}

/** One status change; entries are never edited or deleted (the guide, part D). */
export type StatusChange =
  | { kind: 'inactivate'; entryId: string; version: number; reason: string }
  | { kind: 'resolve'; entryId: string; version: number; resolvedOn?: string | undefined }
  | { kind: 'stop'; entryId: string; version: number; stoppedOn?: string | undefined }
  | {
      kind: 'entered-in-error';
      section: NewEntry['section'];
      entryId: string;
      version: number;
      reason: string;
    };

const ENTERED_IN_ERROR = {
  allergies: '/api/v1/patients/{patientId}/allergies/{entryId}/entered-in-error',
  conditions: '/api/v1/patients/{patientId}/conditions/{entryId}/entered-in-error',
  medications: '/api/v1/patients/{patientId}/medications/{entryId}/entered-in-error',
  history: '/api/v1/patients/{patientId}/history-entries/{entryId}/entered-in-error',
} as const;

/** Changes an entry's status with the version it was read at. */
export function useChangeEntryStatus() {
  const readAgain = useReadAgain();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({ patientId, tenantId, change }: ForPatient & { change: StatusChange }) => {
      const client = getApiClient();
      const options = {
        params: { path: { patientId, entryId: change.entryId } },
        headers: requestHeaders({ tenantId }),
      };
      const { version } = change;
      const result =
        change.kind === 'inactivate'
          ? await client.POST('/api/v1/patients/{patientId}/allergies/{entryId}/inactivate', {
              ...options,
              body: { version, reason: change.reason },
            })
          : change.kind === 'resolve'
            ? await client.POST('/api/v1/patients/{patientId}/conditions/{entryId}/resolve', {
                ...options,
                body: { version, ...(change.resolvedOn && { resolvedOn: change.resolvedOn }) },
              })
            : change.kind === 'stop'
              ? await client.POST('/api/v1/patients/{patientId}/medications/{entryId}/stop', {
                  ...options,
                  body: { version, ...(change.stoppedOn && { stoppedOn: change.stoppedOn }) },
                })
              : await client.POST(ENTERED_IN_ERROR[change.section], {
                  ...options,
                  body: { version, reason: change.reason },
                });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: readAgain,
  });
}

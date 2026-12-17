import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

export type Encounter = components['schemas']['EncounterResponse'];
export type EncounterSummary = components['schemas']['EncounterSummaryResponse'];
export type EncounterHistory = components['schemas']['EncounterHistoryResponse'];

const detailKey = ({ tenantId, encounterId }: { tenantId: string | null; encounterId: string }) => [
  tenantId,
  'encounters',
  'detail',
  encounterId,
];

/**
 * One consultation. Every read is written to the clinic's audit log, so it is read only when a
 * screen opens it (plans/10-consultations.md, P10-2): never again on focus or by a second screen,
 * never retried by itself (a `500` means the log could not be written), and never kept afterwards.
 * Writes put their answer in its place instead of reading it again.
 */
export function useEncounter(encounterId: string) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: detailKey({ tenantId, encounterId }),
    enabled: tenantId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/encounters/{encounterId}', {
        params: { path: { encounterId } },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}

/** What the not-logged list is asked for; the API requires at least one filter. */
export interface EncounterListFilters {
  appointmentId?: string | undefined;
  practitionerMembershipId?: string | undefined;
  status?: Encounter['status'] | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

/**
 * Consultations found by appointment, practitioner or status, newest first, one page with its counts:
 * no clinical text, and not logged.
 */
export function useEncounterList(filters: EncounterListFilters) {
  const tenantId = useActiveTenantId();
  const { appointmentId, practitionerMembershipId, status, page, pageSize } = filters;
  return useQuery({
    queryKey: [tenantId, 'encounters', 'list', filters],
    enabled: tenantId !== null && !!(appointmentId ?? practitionerMembershipId ?? status),
    gcTime: 0,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/encounters', {
        params: {
          query: {
            ...(appointmentId && { appointmentId }),
            ...(practitionerMembershipId && { practitionerMembershipId }),
            ...(status && { status }),
            ...(page && { page }),
            ...(pageSize && { pageSize }),
          },
        },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}

/** A patient's consultations, newest first. Logged like a record, so read only when asked for. */
export function usePatientEncounters({
  patientId,
  page,
  pageSize,
  includeVoided,
  enabled,
}: {
  patientId: string;
  page: number;
  pageSize: number;
  includeVoided: boolean;
  /** False until the person asks to see them. */
  enabled: boolean;
}) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'encounters', 'patient', patientId, { page, pageSize, includeVoided }],
    enabled: enabled && tenantId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/patients/{patientId}/encounters', {
        params: {
          path: { patientId },
          query: { page, pageSize, ...(includeVoided && { includeVoided: true }) },
        },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}

/** Where a write's answer goes: in place of the record, which is not read again (P10-2). */
function useReplaceRecord() {
  const queryClient = useQueryClient();
  return (
    encounter: Encounter,
    { tenantId, encounterId }: { tenantId: string; encounterId: string },
  ) => {
    queryClient.setQueryData(detailKey({ tenantId, encounterId }), encounter);
  };
}

/** What a save may change; the version is passed beside it. */
export type EncounterChanges = Omit<components['schemas']['SaveEncounterDraftDto'], 'version'>;

/** Saves the draft (autosave). The answer replaces the record; nothing is read again. */
export function useSaveEncounter() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    // The variables are clinical text: not kept once the screen is gone.
    gcTime: 0,
    mutationFn: async ({
      encounterId,
      tenantId,
      version,
      changes,
    }: {
      encounterId: string;
      tenantId: string;
      version: number;
      changes: EncounterChanges;
    }) => {
      const result = await getApiClient().PATCH('/api/v1/encounters/{encounterId}', {
        params: { path: { encounterId } },
        body: { version, ...changes },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

export type NewVitalSigns = components['schemas']['RecordVitalSignsDto'];

/** Records one set of vital signs; the key makes a repeat harmless. The answer replaces the record. */
export function useRecordVitalSigns() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({
      encounterId,
      tenantId,
      idempotencyKey,
      body,
    }: {
      encounterId: string;
      tenantId: string;
      idempotencyKey: string;
      body: NewVitalSigns;
    }) => {
      const result = await getApiClient().POST('/api/v1/encounters/{encounterId}/vital-signs', {
        params: { path: { encounterId } },
        body,
        headers: requestHeaders({ tenantId, idempotencyKey }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

/** Removes a mistyped set while a draft. The answer (not `204`: its version moved on) replaces it. */
export function useRemoveVitalSigns() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    mutationFn: async ({
      encounterId,
      tenantId,
      vitalSignsId,
    }: {
      encounterId: string;
      tenantId: string;
      vitalSignsId: string;
    }) => {
      const result = await getApiClient().DELETE(
        '/api/v1/encounters/{encounterId}/vital-signs/{vitalSignsId}',
        {
          params: { path: { encounterId, vitalSignsId } },
          headers: requestHeaders({ tenantId }),
        },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

export type NewDiagnosis = components['schemas']['AddDiagnosisDto'];
export type DiagnosisChanges = components['schemas']['ChangeDiagnosisDto'];

interface InRecord {
  encounterId: string;
  tenantId: string;
}

/** Adds a diagnosis while a draft (`encounters.document`). The answer replaces the record. */
export function useAddDiagnosis() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({ encounterId, tenantId, body }: InRecord & { body: NewDiagnosis }) => {
      const result = await getApiClient().POST('/api/v1/encounters/{encounterId}/diagnoses', {
        params: { path: { encounterId } },
        body,
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

/** Changes a diagnosis; marking it primary moves the flag from the current one. */
export function useChangeDiagnosis() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({
      encounterId,
      tenantId,
      diagnosisId,
      body,
    }: InRecord & { diagnosisId: string; body: DiagnosisChanges }) => {
      const result = await getApiClient().PATCH(
        '/api/v1/encounters/{encounterId}/diagnoses/{diagnosisId}',
        {
          params: { path: { encounterId, diagnosisId } },
          body,
          headers: requestHeaders({ tenantId }),
        },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

export function useRemoveDiagnosis() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    mutationFn: async ({
      encounterId,
      tenantId,
      diagnosisId,
    }: InRecord & { diagnosisId: string }) => {
      const result = await getApiClient().DELETE(
        '/api/v1/encounters/{encounterId}/diagnoses/{diagnosisId}',
        {
          params: { path: { encounterId, diagnosisId } },
          headers: requestHeaders({ tenantId }),
        },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

export type Prescription = NonNullable<Encounter['prescription']>;
export type PrescriptionBody = components['schemas']['SavePrescriptionDto'];

/**
 * Saves the prescription of a draft (`encounters.document`): it replaces the whole list and the notes.
 * No `version` is sent, but the consultation's moves on: the answer replaces the record.
 */
export function useSavePrescription() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({ encounterId, tenantId, body }: InRecord & { body: PrescriptionBody }) => {
      const result = await getApiClient().PUT('/api/v1/encounters/{encounterId}/prescription', {
        params: { path: { encounterId } },
        body,
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

/** Removes the prescription of a draft; the answer replaces the record. */
export function useRemovePrescription() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    mutationFn: async ({ encounterId, tenantId }: InRecord) => {
      const result = await getApiClient().DELETE('/api/v1/encounters/{encounterId}/prescription', {
        params: { path: { encounterId } },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

/**
 * Signs the draft (`encounters.sign`, its own practitioner only). Its appointment becomes completed
 * and its consultation list changes, so both are asked again.
 */
export function useSignEncounter() {
  const queryClient = useQueryClient();
  const replaceRecord = useReplaceRecord();
  return useMutation({
    mutationFn: async ({ encounterId, tenantId, version }: InRecord & { version: number }) => {
      const result = await getApiClient().POST('/api/v1/encounters/{encounterId}/sign', {
        params: { path: { encounterId } },
        body: { version },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: async (encounter, variables) => {
      replaceRecord(encounter, variables);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [variables.tenantId, 'appointments'] }),
        queryClient.invalidateQueries({ queryKey: [variables.tenantId, 'encounters', 'list'] }),
      ]);
    },
  });
}

/** Voids a draft started by mistake: kept, never deleted; its appointment stays checked in. */
export function useVoidEncounter() {
  const queryClient = useQueryClient();
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({
      encounterId,
      tenantId,
      version,
      reason,
    }: InRecord & { version: number; reason: string }) => {
      const result = await getApiClient().POST('/api/v1/encounters/{encounterId}/void', {
        params: { path: { encounterId } },
        body: { version, reason },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: async (encounter, variables) => {
      replaceRecord(encounter, variables);
      await queryClient.invalidateQueries({
        queryKey: [variables.tenantId, 'encounters', 'list'],
      });
    },
  });
}

export type NewAmendment = components['schemas']['AmendEncounterDto'];

/** Adds a permanent correction to a signed consultation; the key makes a repeat harmless. */
export function useAddAmendment() {
  const replaceRecord = useReplaceRecord();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({
      encounterId,
      tenantId,
      idempotencyKey,
      body,
    }: InRecord & { idempotencyKey: string; body: NewAmendment }) => {
      const result = await getApiClient().POST('/api/v1/encounters/{encounterId}/amendments', {
        params: { path: { encounterId } },
        body,
        headers: requestHeaders({ tenantId, idempotencyKey }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: replaceRecord,
  });
}

export type NewEncounter = components['schemas']['StartEncounterDto'];

/** Starts a consultation in the clinic the page was opened in; the key makes a repeat harmless. */
export function useStartEncounter() {
  const queryClient = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: async ({
      body,
      tenantId,
      idempotencyKey,
    }: {
      body: NewEncounter;
      tenantId: string;
      idempotencyKey: string;
    }) => {
      const result = await getApiClient().POST('/api/v1/encounters', {
        body,
        headers: requestHeaders({ tenantId, idempotencyKey }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    // Whatever the answer: a refusal may mean someone else started one.
    onSettled: (_encounter, _error, { tenantId }) =>
      queryClient.invalidateQueries({ queryKey: [tenantId, 'encounters', 'list'] }),
  });
}

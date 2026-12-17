import { useCallback, useEffect, useRef, useState } from 'react';

import { asApiError, isApiError, type ApiError } from '@/api/errors.ts';
import { useOpenedClinic } from '@/lib/opened-clinic.tsx';

import {
  useAddDiagnosis,
  useChangeDiagnosis,
  useRecordVitalSigns,
  useRemoveDiagnosis,
  useRemovePrescription,
  useRemoveVitalSigns,
  useSaveEncounter,
  useSavePrescription,
  useSignEncounter,
  useVoidEncounter,
  type DiagnosisChanges,
  type Encounter,
  type EncounterChanges,
  type NewDiagnosis,
  type NewVitalSigns,
  type PrescriptionBody,
} from '../api/encounters.ts';
import { createWriteQueue, WriteNotSent } from '../write-queue.ts';

/** What the person entered that could not be saved, kept on screen to copy. */
export interface NotSavedText {
  label: string;
  text: string;
}

/** "Someone else saved first": the record as the person saw it, as it is now, and what they sent. */
export interface WriteConflict {
  before: Encounter;
  after: Encounter;
  mine: EncounterChanges;
}

/** A field that saves itself: asked to finish before the person leaves. */
export interface SavingField {
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** Its typed text that is not saved yet, if any. */
  unsaved: () => NotSavedText | undefined;
}

interface Context {
  /** The changes a save sent, to mark what was changed on both sides after a conflict. */
  mine?: EncounterChanges;
  /** Shown if the consultation turns out to be signed or voided meanwhile (fields say their own). */
  notSaved?: NotSavedText[];
  /** More refusals that mean the record on screen is out of date (sign, void). */
  staleOn?: string[];
  /** A success settles "someone else saved first" (a save, signing, voiding). */
  settles?: boolean;
}

/**
 * Every change to one open consultation, one at a time and each with the version of the answer
 * before it (P10-3). After `VERSION_CONFLICT` the record is read again (one logged read, which the
 * person's save caused) and the conflict is kept for the page to show (P10-9); after
 * `RECORD_FINALIZED` (or a sign or void refused because it changed) it is read again, and once it is
 * signed or voided it stays read-only, with what was not saved (P10-10). Any other failure changed
 * nothing on the server, so the next change goes with the same version.
 */
export function useConsultationWrites({
  encounter,
  reread,
}: {
  encounter: Encounter;
  /** Reads the record again; throws when it cannot. */
  reread: () => Promise<Encounter>;
}) {
  const { tenantId } = useOpenedClinic();
  const encounterId = encounter.id;
  const saveDraft = useSaveEncounter();
  const addSet = useRecordVitalSigns();
  const removeSet = useRemoveVitalSigns();
  const addDiagnosis = useAddDiagnosis();
  const changeDiagnosis = useChangeDiagnosis();
  const removeDiagnosis = useRemoveDiagnosis();
  const signDraft = useSignEncounter();
  const voidDraft = useVoidEncounter();
  const savePrescription = useSavePrescription();
  const removePrescription = useRemovePrescription();
  const latest = useRef(encounter);
  useEffect(() => {
    latest.current = encounter;
  }, [encounter]);
  const [queue] = useState(() =>
    createWriteQueue<Encounter>({
      version: encounter.version,
      onAnswer: (answer) => {
        latest.current = answer;
      },
    }),
  );
  const [conflict, setConflict] = useState<WriteConflict>();
  const [notSaved, setNotSaved] = useState<NotSavedText[]>([]);
  const [rereadFailure, setRereadFailure] = useState<{ error: ApiError; retry: () => void }>();
  const fields = useRef(new Set<SavingField>());

  async function recover(error: ApiError, context: Context): Promise<void> {
    const before = latest.current;
    // Taken now: once the record is read again as signed, the fields are gone.
    const lost = [
      ...(context.notSaved ?? []),
      ...[...fields.current].flatMap((field) => field.unsaved() ?? []),
    ];
    let fresh: Encounter;
    try {
      fresh = await reread();
    } catch (failure) {
      setRereadFailure({
        error: asApiError(failure),
        retry: () => {
          setRereadFailure(undefined);
          void recover(error, context);
        },
      });
      return;
    }
    latest.current = fresh;
    if (fresh.status !== 'draft') {
      // Signed or voided: it can no longer change, so the queue stays stopped.
      if (lost.length > 0) setNotSaved((kept) => [...kept, ...lost]);
      return;
    }
    queue.restart(fresh.version);
    if (error.code === 'VERSION_CONFLICT')
      setConflict({ before, after: fresh, mine: context.mine ?? {} });
  }

  async function run(write: (version: number) => Promise<Encounter>, context: Context = {}) {
    try {
      const answer = await queue.push(write);
      if (context.settles) setConflict(undefined);
      return answer;
    } catch (error) {
      if (!(error instanceof WriteNotSent)) {
        const apiError = isApiError(error) ? error : undefined;
        const stale = ['VERSION_CONFLICT', 'RECORD_FINALIZED', ...(context.staleOn ?? [])];
        if (apiError && stale.includes(apiError.code)) {
          await recover(apiError, context);
        } else {
          queue.restart(queue.version());
        }
      }
      throw error;
    }
  }

  const register = useCallback((field: SavingField) => {
    fields.current.add(field);
    return () => {
      fields.current.delete(field);
    };
  }, []);

  return {
    conflict,
    notSaved,
    rereadFailure,
    /** Saves draft fields (autosave) or the practitioner (hand over). */
    save: (changes: EncounterChanges) =>
      run((version) => saveDraft.mutateAsync({ encounterId, tenantId, version, changes }), {
        mine: changes,
        settles: true,
      }),
    /** Signs the draft; a refusal that means it changed reads it again. */
    sign: () =>
      run((version) => signDraft.mutateAsync({ encounterId, tenantId, version }), {
        staleOn: ['CONFLICT', 'NOT_ENCOUNTER_PRACTITIONER'],
        settles: true,
      }),
    voidDraft: (reason: string) =>
      run((version) => voidDraft.mutateAsync({ encounterId, tenantId, version, reason }), {
        staleOn: ['CONFLICT'],
        settles: true,
      }),
    recordVitalSigns: ({
      body,
      idempotencyKey,
      notSaved: lost,
    }: {
      body: NewVitalSigns;
      idempotencyKey: string;
      notSaved: NotSavedText[];
    }) =>
      run(() => addSet.mutateAsync({ encounterId, tenantId, idempotencyKey, body }), {
        notSaved: lost,
      }),
    removeVitalSigns: (vitalSignsId: string) =>
      run(() => removeSet.mutateAsync({ encounterId, tenantId, vitalSignsId })),
    addDiagnosis: ({ body, notSaved: lost }: { body: NewDiagnosis; notSaved: NotSavedText[] }) =>
      run(() => addDiagnosis.mutateAsync({ encounterId, tenantId, body }), { notSaved: lost }),
    changeDiagnosis: ({
      diagnosisId,
      body,
      notSaved: lost = [],
    }: {
      diagnosisId: string;
      body: DiagnosisChanges;
      notSaved?: NotSavedText[];
    }) =>
      run(() => changeDiagnosis.mutateAsync({ encounterId, tenantId, diagnosisId, body }), {
        notSaved: lost,
      }),
    removeDiagnosis: (diagnosisId: string) =>
      run(() => removeDiagnosis.mutateAsync({ encounterId, tenantId, diagnosisId })),
    /** Replaces the prescription; what is not saved stays with its field (it registers itself). */
    savePrescription: (body: PrescriptionBody) =>
      run(() => savePrescription.mutateAsync({ encounterId, tenantId, body })),
    /** Removes it; `NOT_FOUND` means it was removed meanwhile, so the record is read again. */
    removePrescription: () =>
      run(() => removePrescription.mutateAsync({ encounterId, tenantId }), {
        staleOn: ['NOT_FOUND'],
      }),
    register,
    /** Finishes every field's save; before leaving the page. */
    flushAll: async (): Promise<void> => {
      await Promise.all([...fields.current].map((field) => field.flush()));
    },
    hasUnsaved: (): boolean =>
      notSaved.length > 0 || [...fields.current].some((field) => field.hasUnsaved()),
  };
}

export type ConsultationWrites = ReturnType<typeof useConsultationWrites>;

import { useLingui } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { useActiveTenantId } from '@/api/session/session-store.ts';
import {
  SigningProblem,
  SigningReadiness,
  type SigningProblemKind,
} from '@/features/prescriptions/SigningReadiness.tsx';
import { patientFullName } from '@/features/patients/patient-name.ts';

import type { Encounter } from '../api/encounters.ts';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { WriteNotSent } from '../write-queue.ts';

/** Refusals after which the page already shows why: the record was read again. */
const SHOWN_BY_THE_PAGE = ['VERSION_CONFLICT', 'CONFLICT', 'NOT_ENCOUNTER_PRACTITIONER'];

/**
 * The page's primary action for the consultation's own practitioner (P10-15). What is being typed
 * is saved first; signing cannot be undone, so it asks.
 */
export function SignButton({
  encounter,
  writes,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
}) {
  const { t } = useLingui();
  const reasonId = useId();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string>();
  // The prescription cannot be signed yet: nothing was signed, and the draft is as it was.
  const [refusal, setRefusal] = useState<SigningProblemKind>();
  const queryClient = useQueryClient();
  const tenantId = useActiveTenantId();
  const profileId = encounter.practitioner.profileId;
  const [signing, setSigning] = useState(false);
  const incomplete = !encounter.assessment?.trim() && encounter.diagnoses.length === 0;
  const name = patientFullName(encounter.patient);

  async function ask(): Promise<void> {
    setProblem(undefined);
    setRefusal(undefined);
    await writes.flushAll();
    if (writes.hasUnsaved()) {
      setProblem(t`Some of what you typed is not saved. Save it again before signing.`);
      return;
    }
    setConfirming(true);
  }

  async function sign(): Promise<void> {
    setSigning(true);
    try {
      await writes.sign();
      notify.success(t`Consultation signed.`);
    } catch (error) {
      if (error instanceof WriteNotSent) {
        setProblem(t`An earlier change to this consultation was not saved.`);
        return;
      }
      const apiError = asApiError(error);
      if (apiError.code === 'PRESCRIBER_DETAILS_MISSING' || apiError.code === 'SIGNATURE_MISSING') {
        setRefusal(apiError.code === 'SIGNATURE_MISSING' ? 'signature' : 'prescriber-details');
        // What the warning above reads may have changed: read it again.
        void queryClient.invalidateQueries({ queryKey: [tenantId, 'prescription-template'] });
        void queryClient.invalidateQueries({ queryKey: [tenantId, 'practitioners'] });
        return;
      }
      if (!SHOWN_BY_THE_PAGE.includes(apiError.code)) setProblem(messageForError(apiError));
    } finally {
      setSigning(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <SigningReadiness profileId={profileId} hasPrescription={encounter.prescription !== null} />
      {refusal && (
        <Alert variant="danger">
          <SigningProblem kind={refusal} profileId={profileId} refused />
        </Alert>
      )}
      {problem && (
        <Alert
          variant="danger"
          onDismiss={() => {
            setProblem(undefined);
          }}
        >
          {problem}
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          unavailable={incomplete}
          aria-describedby={incomplete ? reasonId : undefined}
          loading={signing}
          loadingText={t`Signing…`}
          onClick={() => void ask()}
        >
          {t`Sign consultation`}
        </Button>
        {incomplete && <p id={reasonId}>{t`Add an assessment or a diagnosis to sign.`}</p>}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t`Sign the consultation of ${name}?`}
        description={t`Signing cannot be undone. The record can then only be corrected with an amendment.`}
        confirmLabel={t`Sign`}
        destructive={false}
        onConfirm={() => void sign()}
      />
    </div>
  );
}

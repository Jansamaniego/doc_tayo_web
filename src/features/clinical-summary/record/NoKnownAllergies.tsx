import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useConfirmNoKnownAllergies, type ClinicalSummary } from '../api/clinical-summary.ts';
import { hasOwnWords, summaryFailure } from '../summary-errors.ts';

/**
 * "No known allergies" (P10-42), a clinical statement, so it asks first. Offered while allergies were
 * never asked, and again ("Confirm again") once confirmed; never while an allergy is active.
 */
export function NoKnownAllergies({
  patientId,
  patientName,
  allergyState,
  onReread,
}: {
  patientId: string;
  patientName: string;
  allergyState: ClinicalSummary['allergyState'];
  onReread: () => void;
}) {
  const { t } = useLingui();
  const { tenantId } = useOpenedClinic();
  const confirm = useConfirmNoKnownAllergies();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (allergyState === 'has_allergies') return null;

  async function send(): Promise<void> {
    setProblem(undefined);
    try {
      await confirm.mutateAsync({ patientId, tenantId });
      notify.success(t`No known allergies confirmed.`);
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'CONFLICT') {
        onReread();
        setProblem(
          t`An allergy is on the list. Take it off the list before confirming no known allergies.`,
        );
      } else if (hasOwnWords(apiError)) {
        const outcome = summaryFailure({ error: apiError });
        if (outcome.reread) onReread();
        setProblem(outcome.message);
      } else {
        setProblem(messageForError(apiError));
      }
    }
  }

  return (
    <>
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
      <Button
        variant="secondary"
        loading={confirm.isPending}
        loadingText={t`Saving…`}
        onClick={() => {
          setAsking(true);
        }}
      >
        {allergyState === 'no_known_allergies' ? t`Confirm again` : t`No known allergies`}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t`Confirm that ${patientName} has no known allergies?`}
        description={t`This records that the patient was asked and has no known allergies.`}
        confirmLabel={t`Confirm`}
        destructive={false}
        onConfirm={() => void send()}
      />
    </>
  );
}

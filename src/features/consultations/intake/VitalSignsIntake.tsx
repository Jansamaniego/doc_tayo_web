import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';

import type { Encounter } from '../api/encounters.ts';
import { VitalSigns, type VitalSignsSet } from '../record/RecordSections.tsx';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { MAX_VITAL_SIGN_SETS } from '../vital-sign-rules.ts';
import { WriteNotSent } from '../write-queue.ts';
import { VitalSignsDialog } from './VitalSignsDialog.tsx';

/** The vital signs while a draft (P10-12): record a set, remove a mistyped one. */
export function VitalSignsIntake({
  encounter,
  writes,
  timeZone,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
  timeZone: string;
}) {
  const { t } = useLingui();
  const [recording, setRecording] = useState(false);
  const [removing, setRemoving] = useState<{ set: VitalSignsSet; when: string }>();
  const [removeFailure, setRemoveFailure] = useState<string>();
  const full = encounter.vitalSigns.length >= MAX_VITAL_SIGN_SETS;
  const removingWhen = removing?.when ?? '';

  async function remove(set: VitalSignsSet): Promise<void> {
    setRemoveFailure(undefined);
    try {
      await writes.removeVitalSigns(set.id);
    } catch (error) {
      const reason =
        error instanceof WriteNotSent
          ? t`An earlier change to this consultation was not saved.`
          : messageForError(asApiError(error));
      setRemoveFailure(t`The set was not removed. ${reason}`);
    }
  }

  return (
    <>
      <VitalSigns
        encounter={encounter}
        timeZone={timeZone}
        actions={(set, when) => (
          <Button
            variant="secondary"
            onClick={() => {
              setRemoving({ set, when });
            }}
          >
            {t`Remove`} <span className="sr-only">{t`the set measured at ${when}`}</span>
          </Button>
        )}
        footer={
          <>
            {removeFailure && (
              <Alert
                variant="danger"
                onDismiss={() => {
                  setRemoveFailure(undefined);
                }}
              >
                {removeFailure}
              </Alert>
            )}
            {full ? (
              <p>{t`A consultation can have at most 20 sets of vital signs.`}</p>
            ) : (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRecording(true);
                  }}
                >
                  {t`Record vital signs`}
                </Button>
              </div>
            )}
          </>
        }
      />
      {recording && (
        <VitalSignsDialog
          writes={writes}
          timeZone={timeZone}
          onClose={() => {
            setRecording(false);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        title={t`Remove these vital signs?`}
        description={t`The set measured at ${removingWhen} is removed from this consultation.`}
        confirmLabel={t`Remove`}
        onConfirm={() => {
          if (removing) void remove(removing.set);
        }}
      />
    </>
  );
}

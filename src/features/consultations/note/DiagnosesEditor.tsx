import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';

import type { Encounter } from '../api/encounters.ts';
import { Diagnoses, type Diagnosis } from '../record/RecordSections.tsx';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { WriteNotSent } from '../write-queue.ts';
import { DiagnosisDialog } from './DiagnosisDialog.tsx';

/** The most diagnoses one consultation may have (the API answers `409 CONFLICT` after it). */
const MAX_DIAGNOSES = 20;

/** The diagnoses while a draft (P10-13): add, edit, make primary, remove. */
export function DiagnosesEditor({
  encounter,
  writes,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
}) {
  const { t } = useLingui();
  // undefined: closed; null: adding; a diagnosis: editing it.
  const [editing, setEditing] = useState<Diagnosis | null>();
  const [removing, setRemoving] = useState<Diagnosis>();
  const [failure, setFailure] = useState<string>();
  const full = encounter.diagnoses.length >= MAX_DIAGNOSES;
  const removingName = removing?.description ?? '';

  async function change(write: () => Promise<unknown>): Promise<void> {
    setFailure(undefined);
    try {
      await write();
    } catch (error) {
      const reason =
        error instanceof WriteNotSent
          ? t`An earlier change to this consultation was not saved.`
          : messageForError(asApiError(error));
      setFailure(t`The diagnoses were not changed. ${reason}`);
    }
  }

  return (
    <>
      <Diagnoses
        encounter={encounter}
        actions={(diagnosis) => {
          const name = diagnosis.description;
          return (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditing(diagnosis);
                }}
              >
                {t`Edit`} <span className="sr-only">{name}</span>
              </Button>
              {!diagnosis.isPrimary && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    void change(() =>
                      writes.changeDiagnosis({
                        diagnosisId: diagnosis.id,
                        body: { isPrimary: true },
                      }),
                    )
                  }
                >
                  {t`Make primary`} <span className="sr-only">{t`for ${name}`}</span>
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  setRemoving(diagnosis);
                }}
              >
                {t`Remove`} <span className="sr-only">{name}</span>
              </Button>
            </>
          );
        }}
        footer={
          <>
            {failure && (
              <Alert
                variant="danger"
                onDismiss={() => {
                  setFailure(undefined);
                }}
              >
                {failure}
              </Alert>
            )}
            {full ? (
              <p>{t`A consultation can have at most 20 diagnoses.`}</p>
            ) : (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditing(null);
                  }}
                >
                  {t`Add diagnosis`}
                </Button>
              </div>
            )}
          </>
        }
      />
      {editing !== undefined && (
        <DiagnosisDialog
          diagnosis={editing ?? undefined}
          writes={writes}
          onClose={() => {
            setEditing(undefined);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        title={t`Remove ${removingName}?`}
        description={t`It is removed from this consultation.`}
        confirmLabel={t`Remove`}
        onConfirm={() => {
          if (removing) void change(() => writes.removeDiagnosis(removing.id));
        }}
      />
    </>
  );
}

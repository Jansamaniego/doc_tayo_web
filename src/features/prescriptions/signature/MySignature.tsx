import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { useClinicTimeZone } from '@/features/staff/api/clinic-time-zone.ts';
import { formatDate } from '@/lib/datetime/index.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useRemoveSignature, useSignature } from '../api/signature.ts';
import { SignatureDialog } from './SignatureDialog.tsx';

/**
 * **Remove signature** with its question (P10-60). It is used for the doctor's own signature and,
 * by someone who manages practitioners, for a doctor's, which is never read for them.
 */
function RemoveButton({
  profileId,
  title,
  description,
}: {
  profileId: string;
  title: string;
  description: string;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const remove = useRemoveSignature();
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<ApiError>();
  const [nothingStored, setNothingStored] = useState(false);

  function run(): void {
    setFailure(undefined);
    setNothingStored(false);
    remove.mutate(
      { profileId, tenantId: clinic.tenantId },
      {
        onSuccess: () => {
          notify.success(t`Signature removed.`);
        },
        onError: (error) => {
          const apiError = asApiError(error);
          if (apiError.code === 'NOT_FOUND') setNothingStored(true);
          else setFailure(apiError);
        },
      },
    );
  }

  return (
    <>
      {failure && <SaveFailure error={failure} openedIn={clinic} />}
      {nothingStored && <p role="status">{t`No signature was stored.`}</p>}
      <div>
        <Button
          variant="danger-secondary"
          loading={remove.isPending}
          onClick={() => {
            setAsking(true);
          }}
        >
          {t`Remove signature`}
        </Button>
      </div>
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setAsking(false);
          }}
          title={title}
          description={description}
          confirmLabel={t`Remove signature`}
          onConfirm={run}
        />
      )}
    </>
  );
}

/** For someone who manages practitioners: remove a doctor's signature (a doctor leaves, a device is lost). */
export function RemoveSignature({ profileId, name }: { profileId: string; name: string }) {
  const { t } = useLingui();
  return (
    <RemoveButton
      profileId={profileId}
      title={t`Remove the signature of ${name}?`}
      description={t`Prescriptions ${name} signs from now on will not carry it. Prescriptions already issued keep theirs.`}
    />
  );
}

/**
 * The doctor's own signature (P10-59): the stored image with its date, or none, and the way to store,
 * replace or remove it. It is read when this opens and not kept once it is left.
 */
export function MySignature({ profileId }: { profileId: string }) {
  const { t } = useLingui();
  const signature = useSignature(profileId);
  const timeZone = useClinicTimeZone();
  const [storing, setStoring] = useState(false);

  if (signature.isPending) return <LoadingState label={t`Loading your signature…`} />;
  if (signature.isError) {
    const error = asApiError(signature.error);
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void signature.refetch();
        }}
      />
    );
  }
  const stored = signature.data;
  const date =
    stored && timeZone ? formatDate({ iso: stored.uploadedAt, timeZone, style: 'medium' }) : null;

  return (
    <div className="flex flex-col gap-4">
      {stored ? (
        <div className="flex flex-col gap-2">
          <img
            src={stored.imageDataUrl}
            width={stored.widthPx}
            height={stored.heightPx}
            alt={t`Your stored signature`}
            className="h-auto max-h-32 w-auto max-w-full self-start rounded-md border border-divider bg-surface p-2"
          />
          {date && <p className="text-ink-secondary">{t`Stored ${date}`}</p>}
        </div>
      ) : (
        <p className="text-ink-muted">{t`No signature stored`}</p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant={stored ? 'secondary' : 'primary'}
          onClick={() => {
            setStoring(true);
          }}
        >
          {stored ? t`Replace signature` : t`Store a signature`}
        </Button>
      </div>
      {stored && (
        <RemoveButton
          profileId={profileId}
          title={t`Remove your signature?`}
          description={t`Prescriptions you sign from now on will not carry it. Prescriptions already issued keep theirs.`}
        />
      )}
      {storing && (
        <SignatureDialog
          open
          onOpenChange={(open) => {
            if (!open) setStoring(false);
          }}
          profileId={profileId}
          replacing={stored !== null}
        />
      )}
    </div>
  );
}

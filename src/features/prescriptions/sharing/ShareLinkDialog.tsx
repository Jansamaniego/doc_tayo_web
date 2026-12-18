import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { formatDate } from '@/lib/datetime/index.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import {
  useCreateShareLink,
  useRevokeShareLink,
  useShareLink,
  type ShareLink,
} from '../api/share-link.ts';

/**
 * **Share link** (plans/10-prescription-sharing.md, 10.20, Q64): reads whether the prescription has an
 * active link when it opens, and makes one only on **Create and copy link**. The URL is a secret: it is
 * shown only here, copied or handed to the share sheet, and never put in a toast, a title or the
 * address (PS-4). The dialog is mounted only while open, so the link goes when it closes.
 */
export function ShareLinkDialog({
  encounterId,
  prescriptionNumber,
  timeZone,
  onClose,
}: {
  encounterId: string;
  prescriptionNumber: string;
  /** The branch's zone, for the expiry date. */
  timeZone: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const target = { tenantId: clinic.tenantId, encounterId };
  const link = useShareLink(target);
  const create = useCreateShareLink();
  const revoke = useRevokeShareLink();
  const [failure, setFailure] = useState<ApiError>();
  const [copyProblem, setCopyProblem] = useState(false);
  const [asking, setAsking] = useState(false);
  const title = t`Prescription ${prescriptionNumber}`;
  const canSend = typeof navigator.share === 'function';

  async function copy(url: string): Promise<void> {
    setCopyProblem(false);
    try {
      await navigator.clipboard.writeText(url);
      notify.success(t`Link copied.`);
    } catch {
      setCopyProblem(true);
    }
  }

  async function createAndCopy(): Promise<void> {
    setFailure(undefined);
    try {
      const made = await create.mutateAsync(target);
      await copy(made.url);
    } catch (error) {
      setFailure(asApiError(error));
    }
  }

  async function send(url: string): Promise<void> {
    try {
      await navigator.share({ url, title });
    } catch {
      // Closing the share sheet, or a browser that refused it: the link can still be copied.
    }
  }

  function runRevoke(): void {
    setFailure(undefined);
    revoke.mutate(target, {
      onSuccess: () => {
        notify.success(t`Link revoked.`);
      },
      onError: (error) => {
        const refusal = asApiError(error);
        // Already gone: the dialog shows what is there now.
        if (refusal.code !== 'NOT_FOUND') setFailure(refusal);
      },
    });
  }

  function body(active: ShareLink | null) {
    if (!active) {
      return (
        <div className="flex flex-col gap-4">
          <p>
            {t`There is no link yet. A link opens this prescription without signing in, for 30 days.`}
          </p>
          <div>
            <Button
              loading={create.isPending}
              loadingText={t`Creating…`}
              onClick={() => void createAndCopy()}
            >
              {t`Create and copy link`}
            </Button>
          </div>
        </div>
      );
    }
    const until = formatDate({ iso: active.expiresAt, timeZone, style: 'medium' });
    return (
      <div className="flex flex-col gap-4">
        <p className="font-semibold">{t`Link active until ${until}`}</p>
        <TextField
          label={t`Link`}
          hint={t`Anyone who has it can open the prescription without signing in.`}
          value={active.url}
          readOnly
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
        {copyProblem && (
          <Alert variant="warning">
            {t`The link could not be copied. Select it in the Link field and copy it.`}
          </Alert>
        )}
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void copy(active.url)}>{t`Copy link`}</Button>
          {canSend && (
            <Button variant="secondary" onClick={() => void send(active.url)}>
              {t`Send link…`}
            </Button>
          )}
          <Button
            variant="danger-secondary"
            loading={revoke.isPending}
            onClick={() => {
              setAsking(true);
            }}
          >
            {t`Revoke link`}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Share link for ${prescriptionNumber}`}
      description={t`Send it as text in any app. It works for 30 days, until you revoke it.`}
    >
      <div className="flex flex-col gap-4">
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        {link.isPending ? (
          <LoadingState label={t`Loading the link…`} />
        ) : link.isError ? (
          <ErrorState
            message={messageForError(asApiError(link.error))}
            requestId={asApiError(link.error).requestId}
            onRetry={() => {
              void link.refetch();
            }}
          />
        ) : (
          body(link.data)
        )}
      </div>
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setAsking(false);
          }}
          title={t`Revoke this link?`}
          description={t`Anyone who has this link will no longer be able to open the prescription. You can make a new link afterwards.`}
          confirmLabel={t`Revoke link`}
          onConfirm={runRevoke}
        />
      )}
    </Dialog>
  );
}

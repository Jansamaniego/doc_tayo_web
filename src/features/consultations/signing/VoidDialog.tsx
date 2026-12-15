import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { WriteNotSent } from '../write-queue.ts';

const FORM_ID = 'void-consultation-form';
const MAX_REASON = 500;
/** Refusals after which the page shows the record as it is now (read again). */
const SHOWN_BY_THE_PAGE = ['VERSION_CONFLICT', 'CONFLICT', 'RECORD_FINALIZED'];

/** Voids a draft started by mistake (P10-17), after saving what is being typed. Mounted while open. */
export function VoidDialog({
  writes,
  onClose,
}: {
  writes: ConsultationWrites;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ApiError>();
  const [notice, setNotice] = useState<string>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  async function send(): Promise<void> {
    if (busy.current) return;
    setFailure(undefined);
    setNotice(undefined);
    const typed = reason.trim();
    if (typed === '') {
      setError(t`Say why this consultation is voided.`);
      return;
    }
    if (typed.length > MAX_REASON) {
      setError(t`A reason can have at most 500 characters.`);
      return;
    }
    setError(undefined);
    busy.current = true;
    setSending(true);
    try {
      await writes.flushAll();
      await writes.voidDraft(typed);
      notify.success(t`Consultation voided.`);
      onClose();
    } catch (caught) {
      if (caught instanceof WriteNotSent) {
        setNotice(t`An earlier change to this consultation was not saved.`);
        return;
      }
      const apiError = asApiError(caught);
      if (SHOWN_BY_THE_PAGE.includes(apiError.code)) {
        // Read again: the page shows what changed, or that it was signed.
        onClose();
      } else if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        const detail = apiError.details[0];
        setError(detail ? messageForFieldError(detail) : undefined);
      } else {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Void this consultation?`}
      description={t`The record is kept and marked voided. Its appointment stays checked in, so a new consultation can be started.`}
      dirty={reason !== '' && !sending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button
            variant="danger"
            type="submit"
            form={FORM_ID}
            loading={sending}
            loadingText={t`Voiding…`}
          >
            {t`Void consultation`}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {notice && <Alert variant="warning">{notice}</Alert>}
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        <TextField
          name="reason"
          label={t`Reason`}
          hint={t`For example: Started for the wrong patient`}
          autoComplete="off"
          value={reason}
          error={error}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
      </form>
    </Dialog>
  );
}

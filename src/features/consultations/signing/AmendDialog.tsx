import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { createIdempotentAction } from '@/api/idempotency.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextArea, TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useAddAmendment } from '../api/encounters.ts';

const FORM_ID = 'amendment-form';
const MAX_TEXT = 5000;
const MAX_REASON = 500;

type Field = 'text' | 'reason';

/**
 * A correction to a signed consultation (P10-16), shown beside the note and never merged into it.
 * It is permanent: one key per open dialog, so a double press or a retry adds it once. It needs no
 * version, so it does not wait in the write queue. Mounted only while open.
 */
export function AmendDialog({
  encounterId,
  initialText = '',
  onClose,
}: {
  encounterId: string;
  /** What could not be saved, offered as the correction. */
  initialText?: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const amend = useAddAmendment();
  const [text, setText] = useState(initialText);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [notice, setNotice] = useState<string>();
  const busy = useRef(false);
  const [action] = useState(() => createIdempotentAction());
  const labels: Record<Field, string> = { text: t`Correction`, reason: t`Reason` };

  function show(problems: { field: Field; message: string }[]): void {
    setErrors(Object.fromEntries(problems.map(({ field, message }) => [field, message])));
    setSummary(
      problems.map(({ field, message }) => ({ name: field, label: labels[field], message })),
    );
    setAttempt((count) => count + 1);
  }

  async function send(): Promise<void> {
    if (busy.current) return;
    setFailure(undefined);
    setNotice(undefined);
    const typedReason = reason.trim();
    const problems: { field: Field; message: string }[] = [];
    if (text.trim() === '') problems.push({ field: 'text', message: t`Write the correction.` });
    if (typedReason === '') {
      problems.push({ field: 'reason', message: t`Say why it is corrected.` });
    } else if (typedReason.length > MAX_REASON) {
      problems.push({ field: 'reason', message: t`A reason can have at most 500 characters.` });
    }
    show(problems);
    if (problems.length > 0) return;
    busy.current = true;
    try {
      await action((idempotencyKey) =>
        amend.mutateAsync({
          encounterId,
          tenantId: clinic.tenantId,
          idempotencyKey,
          body: { text, reason: typedReason },
        }),
      );
      notify.success(t`Amendment added.`);
      onClose();
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            field: detail.field === 'reason' ? 'reason' : 'text',
            message: messageForFieldError(detail),
          })),
        );
      } else if (apiError.code === 'CONFLICT') {
        setNotice(t`Only a signed consultation can be amended.`);
      } else {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Add an amendment`}
      description={t`An amendment is permanent. It is shown beside the signed record, with your name and the time.`}
      dirty={(text !== initialText || reason !== '') && !amend.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={FORM_ID}
            loading={amend.isPending}
            loadingText={t`Saving…`}
          >
            {t`Add amendment`}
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
        <FormErrorSummary errors={summary} focusKey={attempt} />
        {notice && <Alert variant="warning">{notice}</Alert>}
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        <TextArea
          name="text"
          label={labels.text}
          maxLength={MAX_TEXT}
          value={text}
          error={errors.text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <TextField
          name="reason"
          label={labels.reason}
          hint={t`For example: Patient corrected the history`}
          autoComplete="off"
          value={reason}
          error={errors.reason}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
      </form>
    </Dialog>
  );
}

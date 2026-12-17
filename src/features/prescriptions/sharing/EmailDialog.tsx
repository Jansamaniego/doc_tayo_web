import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { createIdempotentAction } from '@/api/idempotency.ts';
import { messageForError, messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { LoadingState } from '@/design-system/components/state-views.tsx';
import { TextArea, TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { ActionWithReason } from '@/design-system/patterns/permission.tsx';
import { useRateLimitReason } from '@/features/auth/rate-limit.ts';
import { can } from '@/lib/permissions.ts';
import { SaveFailure, useOpenedClinic, type OpenedClinic } from '@/lib/opened-clinic.tsx';

import { useEmailPrescription, usePatientEmail } from '../api/email.ts';

const MESSAGE_LIMIT = 500;
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+$/;

interface Problems {
  to?: string;
  message?: string;
}

interface EmailDialogProps {
  encounterId: string;
  patientId: string;
  prescriptionNumber: string;
  onClose: () => void;
}

/**
 * **Email to patient** (plans/10-prescription-sharing.md, 10.19): the clinic emails the issued
 * prescription with the PDF attached. **To** starts with the patient's email, read when this opens.
 * The dialog is mounted only while open, so its key, address and message go when it closes.
 */
export function EmailDialog(props: EmailDialogProps) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const session = useSession();
  const mayReadPatient =
    session.status === 'signed-in' && can(session.permissions, 'patients.read');
  const email = usePatientEmail({
    patientId: props.patientId,
    tenantId: clinic.tenantId,
    enabled: mayReadPatient,
  });
  const reading = mayReadPatient && email.isPending;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      title={t`Email prescription ${props.prescriptionNumber}`}
      description={t`The clinic sends it with the prescription attached as a PDF.`}
    >
      {reading ? (
        <LoadingState label={t`Loading the patient’s email…`} />
      ) : (
        <EmailForm
          {...props}
          clinic={clinic}
          patientEmail={email.isSuccess ? email.data : undefined}
        />
      )}
    </Dialog>
  );
}

function EmailForm({
  encounterId,
  onClose,
  clinic,
  patientEmail,
}: EmailDialogProps & {
  clinic: OpenedClinic;
  /** `null`: the patient has none; `undefined`: not known (not read). */
  patientEmail: string | null | undefined;
}) {
  const { t } = useLingui();
  const send = useEmailPrescription();
  const [action] = useState(() => createIdempotentAction());
  const [to, setTo] = useState(patientEmail ?? '');
  const [message, setMessage] = useState('');
  const [problems, setProblems] = useState<Problems>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const waitReason = useRateLimitReason(failure);
  const toLabel = t`To`;
  const messageLabel = t`Message`;

  function refuse(next: Problems): void {
    setProblems(next);
    setSummary([
      ...(next.to ? [{ name: 'to', label: toLabel, message: next.to }] : []),
      ...(next.message ? [{ name: 'message', label: messageLabel, message: next.message }] : []),
    ]);
    setAttempt((count) => count + 1);
  }

  async function submit(): Promise<void> {
    setFailure(undefined);
    const address = to.trim();
    if (address === '') {
      refuse({ to: t`Enter the email address to send to.` });
      return;
    }
    if (!LOOKS_LIKE_EMAIL.test(address)) {
      refuse({ to: t`Enter a valid email address.` });
      return;
    }
    setProblems({});
    setSummary([]);
    const note = message.trim();
    try {
      const queued = await action((idempotencyKey) =>
        send.mutateAsync({
          encounterId,
          tenantId: clinic.tenantId,
          idempotencyKey,
          to: address,
          message: note === '' ? undefined : note,
        }),
      );
      const sentTo = queued.to;
      notify.success(t`Sent to ${sentTo}.`);
      onClose();
    } catch (error) {
      const refusal = asApiError(error);
      if (refusal.code === 'VALIDATION_FAILED' && refusal.details.length > 0) {
        const found: Problems = {};
        for (const detail of refusal.details) {
          if (detail.field === 'message') found.message = messageForFieldError(detail);
          else found.to = messageForFieldError(detail);
        }
        refuse(found);
      } else if (refusal.code === 'PATIENT_EMAIL_MISSING') {
        refuse({ to: messageForError(refusal) });
      } else {
        setFailure(refusal);
      }
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FormErrorSummary errors={summary} focusKey={attempt} />
      {failure && failure.code !== 'RATE_LIMITED' && (
        <SaveFailure error={failure} openedIn={clinic} />
      )}
      <TextField
        name="to"
        type="email"
        autoComplete="off"
        label={toLabel}
        hint={patientEmail === null ? t`This patient has no email address.` : undefined}
        value={to}
        error={problems.to}
        onChange={(event) => {
          setTo(event.target.value);
        }}
      />
      <TextArea
        name="message"
        label={messageLabel}
        optional
        hint={t`Shown above the standard text, for example: Please take the first dose tonight.`}
        maxLength={MESSAGE_LIMIT}
        countFrom={400}
        value={message}
        error={problems.message}
        onChange={(event) => {
          setMessage(event.target.value);
        }}
      />
      <Alert variant="warning">{t`Check the address before sending.`}</Alert>
      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t`Cancel`}
        </Button>
        <ActionWithReason
          type="submit"
          loading={send.isPending}
          loadingText={t`Sending…`}
          reason={waitReason}
        >
          {t`Send email`}
        </ActionWithReason>
      </div>
    </form>
  );
}

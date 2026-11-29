import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { RadioGroup } from '@/design-system/components/choice-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { SaveFailure, type OpenedClinic } from '@/lib/opened-clinic.tsx';

const MAX_REASON = 500;
const FORM_ID = 'cancel-appointment-form';
const OTHER = 'other';

/** Asks why (the API requires a reason), then cancels. Mounted only while open. */
export function CancelDialog({
  patientName,
  clinic,
  onSend,
  onClose,
}: {
  patientName: string;
  /** The clinic the appointment was shown in. */
  clinic: OpenedClinic;
  /** Rejects only for what the dialog should show; it then stays open. */
  onSend: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const [choice, setChoice] = useState('');
  const [other, setOther] = useState('');
  const [errors, setErrors] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [sending, setSending] = useState(false);
  /** The safe choice has the focus when the dialog opens. */
  const goBack = useRef<HTMLButtonElement>(null);
  const isOther = choice === OTHER;
  const label = t`Reason`;
  const quickChoices = [
    t`Patient called to cancel`,
    t`Practitioner unavailable`,
    t`Booked by mistake`,
  ];
  const errorOf = (name: string) => errors.find((entry) => entry.name === name)?.message;

  function show(message: string): void {
    setErrors([{ name: isOther ? 'otherReason' : 'reason', label, message }]);
    setAttempt((count) => count + 1);
  }

  async function send(): Promise<void> {
    if (sending) return;
    setErrors([]);
    setFailure(undefined);
    const reason = isOther ? other.trim() : choice;
    if (reason === '') {
      show(isOther ? t`Say why it is cancelled.` : t`Choose a reason.`);
      return;
    }
    if (reason.length > MAX_REASON) {
      show(t`A reason can have at most ${MAX_REASON} characters.`);
      return;
    }
    setSending(true);
    try {
      await onSend(reason);
      onClose();
    } catch (error) {
      const apiError = asApiError(error);
      const refused = apiError.details.find((detail) => detail.field === 'reason');
      if (refused) show(messageForFieldError(refused));
      else setFailure(apiError);
      setSending(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Cancel the appointment?`}
      description={t`The appointment of ${patientName}. This cannot be undone. The time becomes free again.`}
      dirty={other.trim() !== '' && !sending}
      initialFocus={goBack}
      footer={
        <>
          <Button ref={goBack} variant="secondary" onClick={onClose}>
            {t`Go back`}
          </Button>
          <Button
            variant="danger"
            type="submit"
            form={FORM_ID}
            loading={sending}
            loadingText={t`Cancelling…`}
          >
            {t`Cancel appointment`}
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
        <FormErrorSummary errors={errors} focusKey={attempt} />
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        <RadioGroup
          legend={label}
          name="reason"
          hint={t`Not symptoms: every staff member can read this.`}
          error={errorOf('reason')}
          options={[
            ...quickChoices.map((reason) => ({ value: reason, label: reason })),
            { value: OTHER, label: t`Other reason` },
          ]}
          value={choice}
          onChange={setChoice}
        />
        {isOther && (
          <TextField
            label={t`What happened?`}
            name="otherReason"
            autoComplete="off"
            error={errorOf('otherReason')}
            value={other}
            onChange={(event) => {
              setOther(event.target.value);
            }}
          />
        )}
      </form>
    </Dialog>
  );
}

import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import type { DiagnosisChanges } from '../api/encounters.ts';
import type { Diagnosis } from '../record/RecordSections.tsx';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { WriteNotSent } from '../write-queue.ts';

const FORM_ID = 'diagnosis-form';
const MAX_DESCRIPTION = 500;
/** The format the API checks until the code search arrives: a letter, two digits, then up to four more. */
const ICD10 = /^[A-Za-z]\d{2}(\.?[A-Za-z0-9]{1,4})?$/;

type Field = 'description' | 'icd10Code';

/** Add a diagnosis, or edit `diagnosis` (P10-13). Mounted only while open. */
export function DiagnosisDialog({
  diagnosis,
  writes,
  onClose,
}: {
  /** The one to edit; none to add. */
  diagnosis?: Diagnosis | undefined;
  writes: ConsultationWrites;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const [description, setDescription] = useState(diagnosis?.description ?? '');
  const [code, setCode] = useState(diagnosis?.icd10Code ?? '');
  const [isPrimary, setIsPrimary] = useState(diagnosis?.isPrimary ?? false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [notice, setNotice] = useState<string>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const labels: Record<Field, string> = {
    description: t`Description`,
    icd10Code: t`ICD-10 code`,
  };
  const dirty =
    description !== (diagnosis?.description ?? '') ||
    code !== (diagnosis?.icd10Code ?? '') ||
    isPrimary !== (diagnosis?.isPrimary ?? false);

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
    const typedDescription = description.trim();
    const typedCode = code.trim().toUpperCase();
    const problems: { field: Field; message: string }[] = [];
    if (typedDescription === '') {
      problems.push({ field: 'description', message: t`Describe the diagnosis.` });
    } else if (typedDescription.length > MAX_DESCRIPTION) {
      problems.push({
        field: 'description',
        message: t`A description can have at most 500 characters.`,
      });
    }
    if (typedCode !== '' && !ICD10.test(typedCode)) {
      problems.push({ field: 'icd10Code', message: t`Enter a code such as J06.9 or A90.` });
    }
    show(problems);
    if (problems.length > 0) return;

    const notSaved = [
      {
        label: t`Diagnosis`,
        text: typedCode ? `${typedDescription} (${typedCode})` : typedDescription,
      },
    ];
    busy.current = true;
    setSending(true);
    try {
      if (diagnosis) {
        const body: DiagnosisChanges = {
          ...(typedDescription !== diagnosis.description && { description: typedDescription }),
          ...((typedCode || null) !== diagnosis.icd10Code && { icd10Code: typedCode || null }),
          ...(isPrimary !== diagnosis.isPrimary && { isPrimary }),
        };
        if (Object.keys(body).length > 0) {
          await writes.changeDiagnosis({ diagnosisId: diagnosis.id, body, notSaved });
        }
      } else {
        await writes.addDiagnosis({
          body: {
            description: typedDescription,
            ...(typedCode && { icd10Code: typedCode }),
            isPrimary,
          },
          notSaved,
        });
      }
      onClose();
    } catch (error) {
      if (error instanceof WriteNotSent) {
        setNotice(
          t`An earlier change to this consultation was not saved. Press Save diagnosis again.`,
        );
        return;
      }
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            field: detail.field === 'icd10Code' ? 'icd10Code' : 'description',
            message: messageForFieldError(detail),
          })),
        );
      } else if (apiError.code === 'CONFLICT' && !diagnosis) {
        setNotice(t`A consultation can have at most 20 diagnoses.`);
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
      title={diagnosis ? t`Edit diagnosis` : t`Add diagnosis`}
      dirty={dirty && !sending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={FORM_ID}
            loading={sending}
            loadingText={t`Saving…`}
          >
            {t`Save diagnosis`}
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
        <TextField
          name="description"
          label={labels.description}
          autoComplete="off"
          value={description}
          error={errors.description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
        <TextField
          name="icd10Code"
          label={labels.icd10Code}
          hint={t`Optional. Code search comes later.`}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="uppercase"
          value={code}
          error={errors.icd10Code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
        <Checkbox
          label={t`Primary diagnosis`}
          checked={isPrimary}
          onCheckedChange={(checked) => {
            setIsPrimary(checked === true);
          }}
        />
      </form>
    </Dialog>
  );
}

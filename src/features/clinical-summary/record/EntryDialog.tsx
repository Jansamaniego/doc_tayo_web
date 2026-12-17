import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { createIdempotentAction } from '@/api/idempotency.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { RadioGroup } from '@/design-system/components/choice-fields.tsx';
import { PartialDateField } from '@/design-system/components/date-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextArea, TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useRecordEntry, type ClinicalSummary, type NewEntry } from '../api/clinical-summary.ts';
import { hasOwnWords, summaryFailure } from '../summary-errors.ts';
import type { EntryForm, FieldSpec, Values } from './use-entry-forms.ts';

const shown = (field: FieldSpec, values: Values): boolean =>
  !('shownIf' in field) || !field.shownIf || field.shownIf(values);

/**
 * One add dialog of the clinical summary (P10-41): the form's fields checked before sending, one
 * `Idempotency-Key` per open dialog, and the summary read again after a save. Mounted while open.
 */
export function EntryDialog({
  form,
  patientId,
  summary,
  today,
  onReread,
  onClose,
}: {
  form: EntryForm;
  patientId: string;
  /** What is on screen: to name an entry an attempt duplicates. */
  summary: ClinicalSummary;
  /** Today in the clinic's zone: a later date is refused. */
  today: string;
  onReread: () => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const record = useRecordEntry();
  const [values, setValues] = useState<Values>(form.initial);
  const [incomplete, setIncomplete] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summaryEntries, setSummaryEntries] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<ApiError>();
  const busy = useRef(false);
  const [action] = useState(() => createIdempotentAction());
  const formId = `add-${form.section}`;
  const fields = form.fields.filter((field) => shown(field, values));
  const dirty = Object.entries(values).some(
    ([name, value]) => value !== (form.initial[name] ?? ''),
  );

  const set = (name: string, value: string): void => {
    setValues((current) => ({ ...current, [name]: value }));
  };
  function show(problems: SummaryEntry[]): void {
    setErrors(Object.fromEntries(problems.map(({ name, message }) => [name, message])));
    setSummaryEntries(problems);
    setAttempt((count) => count + 1);
  }

  /** The problems of what was typed, in the order of the form. */
  function problems(): SummaryEntry[] {
    const found: SummaryEntry[] = [];
    for (const field of fields) {
      const value = (values[field.name] ?? '').trim();
      let message: string | undefined;
      if (field.kind === 'date') {
        if (incomplete[field.name]) message = t`Check this date.`;
      } else if (value === '') {
        message = field.required;
      } else if (field.kind !== 'choice') {
        if (value.length > field.max) message = t`At most ${field.max} characters.`;
        else message = field.check?.(value);
      }
      if (message) found.push({ name: field.name, label: field.label, message });
    }
    return found;
  }

  /** Only what was entered, trimmed; the API's field names. */
  function body(): Record<string, string> {
    const sent: Record<string, string> = {};
    for (const field of fields) {
      const value = (values[field.name] ?? '').trim();
      if (value === '') continue;
      sent[field.name] =
        field.kind !== 'choice' && field.kind !== 'date' && field.sent ? field.sent(value) : value;
    }
    return sent;
  }

  async function send(): Promise<void> {
    if (busy.current) return;
    setNotice(undefined);
    setFailure(undefined);
    const found = problems();
    show(found);
    if (found.length > 0) return;
    busy.current = true;
    // The fields are the DTO's own (use-entry-forms.ts), checked against its limits above.
    const entry = { section: form.section, body: body() } as NewEntry;
    try {
      await action((idempotencyKey) =>
        record.mutateAsync({ patientId, tenantId: clinic.tenantId, idempotencyKey, entry }),
      );
      notify.success(form.done);
      onClose();
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            name: detail.field,
            label: form.fields.find((field) => field.name === detail.field)?.label ?? detail.field,
            message: messageForFieldError(detail),
          })),
        );
      } else if (hasOwnWords(apiError)) {
        const outcome = summaryFailure({
          error: apiError,
          existing: form.existing(values, summary),
        });
        if (outcome.reread) onReread();
        setNotice(outcome.message);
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
      title={form.title}
      dirty={dirty && !record.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={formId}
            loading={record.isPending}
            loadingText={t`Saving…`}
          >
            {form.save}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <FormErrorSummary errors={summaryEntries} focusKey={attempt} />
        {notice && <Alert variant="warning">{notice}</Alert>}
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        {fields.map((field) => {
          const value = values[field.name] ?? '';
          const error = errors[field.name];
          const optional = field.kind !== 'date' && !field.required;
          if (field.kind === 'choice') {
            return (
              <RadioGroup
                key={field.name}
                legend={field.label}
                name={field.name}
                options={field.options}
                value={value}
                error={error}
                onChange={(next) => {
                  set(field.name, next);
                }}
              />
            );
          }
          if (field.kind === 'date') {
            return (
              <PartialDateField
                key={field.name}
                legend={field.label}
                hint={field.hint}
                optional
                name={field.name}
                today={today}
                value={value}
                error={error}
                onChange={(next) => {
                  set(field.name, next);
                }}
                onIncompleteChange={(next) => {
                  setIncomplete((current) => ({ ...current, [field.name]: next }));
                }}
              />
            );
          }
          const Control = field.kind === 'long' ? TextArea : TextField;
          return (
            <Control
              key={field.name}
              name={field.name}
              label={field.label}
              hint={field.hint}
              optional={optional}
              autoComplete="off"
              value={value}
              error={error}
              onChange={(event) => {
                set(field.name, event.target.value);
              }}
            />
          );
        })}
      </form>
    </Dialog>
  );
}

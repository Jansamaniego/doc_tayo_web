import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { PartialDateField } from '@/design-system/components/date-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { formatPartialDate, isBeforeStart } from '@/lib/datetime/partial-date.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import { useChangeEntryStatus, type NewEntry } from '../api/clinical-summary.ts';
import { hasOwnWords, summaryFailure } from '../summary-errors.ts';

const MAX_REASON = 500;
const FORM_ID = 'status-change-form';

/** The change asked for, on one entry (P10-43). */
export type ChangeRequest =
  | { kind: 'inactivate'; entryId: string; version: number; name: string }
  | {
      kind: 'resolve' | 'stop';
      entryId: string;
      version: number;
      name: string;
      /** The entry's onset or start, which the end date may not precede. */
      start: string | null;
    }
  | {
      kind: 'entered-in-error';
      section: NewEntry['section'];
      entryId: string;
      version: number;
      name: string;
    };

/**
 * One status change of a clinical summary entry: entries are never edited or deleted, they change
 * status with the version they were read at (the guide, part D). Mounted while open.
 */
export function StatusChangeDialog({
  request,
  patientId,
  today,
  onReread,
  onClose,
}: {
  request: ChangeRequest;
  patientId: string;
  /** Today in the clinic's zone: a later date is refused. */
  today: string;
  onReread: () => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const change = useChangeEntryStatus();
  const [text, setText] = useState('');
  const [incomplete, setIncomplete] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<ApiError>();
  /** Read again after a refusal: this dialog's version is out of date, so it can only close. */
  const [stale, setStale] = useState(false);
  const busy = useRef(false);
  const { name } = request;
  const dated = request.kind === 'resolve' || request.kind === 'stop';
  // The field is the API's: `reason`, `resolvedOn` or `stoppedOn`.
  const field =
    request.kind === 'resolve' ? 'resolvedOn' : request.kind === 'stop' ? 'stoppedOn' : 'reason';
  const words = {
    inactivate: {
      title: t`Mark ${name} as no longer applying?`,
      description: t`It stays in the record, marked as no longer applying. If it applies again, add it again.`,
      label: t`Reason`,
    },
    resolve: {
      title: t`Mark ${name} as resolved?`,
      description: t`If it comes back, add it again as a new condition.`,
      label: t`Resolved on`,
    },
    stop: {
      title: t`Mark ${name} as stopped?`,
      description: t`If it is started again, add it again.`,
      label: t`Stopped on`,
    },
    'entered-in-error': {
      title: t`Mark ${name} as entered in error?`,
      description: t`It stays in the record, struck through, and leaves the lists. Enter it again correctly if needed.`,
      label: t`Why is this entered in error?`,
    },
  }[request.kind];

  function show(problems: SummaryEntry[]): void {
    setErrors(Object.fromEntries(problems.map((problem) => [problem.name, problem.message])));
    setSummary(problems);
    setAttempt((count) => count + 1);
  }

  /** What is wrong with what was entered, before anything is sent. */
  function problem(): string | undefined {
    const value = text.trim();
    if (!dated) {
      if (value === '') return t`Say why.`;
      if (value.length > MAX_REASON) return t`At most ${MAX_REASON} characters.`;
      return undefined;
    }
    if (incomplete) return t`Check this date.`;
    if (value !== '' && request.start && isBeforeStart({ date: value, start: request.start })) {
      const start = formatPartialDate(request.start);
      return request.kind === 'resolve'
        ? t`It cannot be before the onset (${start}).`
        : t`It cannot be before the start (${start}).`;
    }
    return undefined;
  }

  async function send(): Promise<void> {
    if (busy.current) return;
    setNotice(undefined);
    setFailure(undefined);
    const found = problem();
    show(found ? [{ name: field, label: words.label, message: found }] : []);
    if (found) return;
    const value = text.trim();
    const { entryId, version } = request;
    busy.current = true;
    try {
      await change.mutateAsync({
        patientId,
        tenantId: clinic.tenantId,
        change:
          request.kind === 'inactivate'
            ? { kind: 'inactivate', entryId, version, reason: value }
            : request.kind === 'entered-in-error'
              ? {
                  kind: 'entered-in-error',
                  section: request.section,
                  entryId,
                  version,
                  reason: value,
                }
              : request.kind === 'resolve'
                ? { kind: 'resolve', entryId, version, ...(value && { resolvedOn: value }) }
                : { kind: 'stop', entryId, version, ...(value && { stoppedOn: value }) },
      });
      notify.success(t`Clinical summary updated.`);
      onClose();
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            name: field,
            label: words.label,
            message: messageForFieldError(detail),
          })),
        );
      } else if (hasOwnWords(apiError)) {
        const outcome = summaryFailure({ error: apiError });
        if (outcome.reread) {
          onReread();
          setStale(true);
        }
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
      title={words.title}
      description={words.description}
      dirty={text !== '' && !change.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {stale ? t`Back to the summary` : t`Cancel`}
          </Button>
          {!stale && (
            <Button
              variant="primary"
              type="submit"
              form={FORM_ID}
              loading={change.isPending}
              loadingText={t`Saving…`}
            >
              {t`Save`}
            </Button>
          )}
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
        {dated ? (
          <PartialDateField
            legend={words.label}
            optional
            name={field}
            today={today}
            value={text}
            error={errors[field]}
            onChange={setText}
            onIncompleteChange={setIncomplete}
          />
        ) : (
          <TextField
            name={field}
            label={words.label}
            autoComplete="off"
            value={text}
            error={errors[field]}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
        )}
      </form>
    </Dialog>
  );
}

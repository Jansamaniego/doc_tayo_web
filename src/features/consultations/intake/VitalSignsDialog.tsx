import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { createIdempotentAction } from '@/api/idempotency.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { RadioGroup } from '@/design-system/components/choice-fields.tsx';
import { TimeField } from '@/design-system/components/date-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { vitalSignsLines } from '../vital-signs-display.ts';
import {
  EMPTY_VITAL_SIGNS,
  measuredAtFor,
  toMeasurements,
  vitalSignsProblems,
  type Measurements,
  type VitalSignField,
  type VitalSignsText,
} from '../vital-sign-rules.ts';
import { WriteNotSent } from '../write-queue.ts';

const FORM_ID = 'vital-signs-form';
const TIME_NAME = 'measuredAt';

/** The measurements as lines of text, to keep if they cannot be saved. */
function asText(measurements: Measurements): string {
  const set = {
    systolicMmhg: null,
    diastolicMmhg: null,
    heartRateBpm: null,
    respiratoryRate: null,
    temperatureC: null,
    oxygenSaturationPct: null,
    weightKg: null,
    heightCm: null,
    bmi: null,
    ...measurements,
  };
  return vitalSignsLines(set)
    .map(({ label, shown }) => `${label}: ${shown}`)
    .join('\n');
}

/** One set of vital signs (P10-12), in metric units. Mounted only while open. */
export function VitalSignsDialog({
  writes,
  timeZone,
  onClose,
}: {
  writes: ConsultationWrites;
  timeZone: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const [typed, setTyped] = useState<VitalSignsText>(EMPTY_VITAL_SIGNS);
  const [when, setWhen] = useState<'now' | 'earlier'>('now');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [notice, setNotice] = useState<string>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  // One key for this set: a double press or a retry records it once.
  const [action] = useState(() => createIdempotentAction());

  const labels: Record<VitalSignField | 'measuredAt', string> = {
    systolicMmhg: t`Systolic (mmHg)`,
    diastolicMmhg: t`Diastolic (mmHg)`,
    heartRateBpm: t`Heart rate (beats per minute)`,
    respiratoryRate: t`Breathing rate (breaths per minute)`,
    temperatureC: t`Temperature (°C)`,
    oxygenSaturationPct: t`Oxygen saturation (%)`,
    weightKg: t`Weight (kg)`,
    heightCm: t`Height (cm)`,
    measuredAt: t`Time measured`,
  };
  const dirty = Object.values(typed).some((value) => value !== '') || when === 'earlier';

  function show(problems: SummaryEntry[]): void {
    setErrors(Object.fromEntries(problems.map(({ name, message }) => [name, message])));
    setSummary(problems);
    setAttempt((count) => count + 1);
  }

  /** A problem without a field of its own is linked to the first field. */
  const entryFor = (field: string, message: string): SummaryEntry =>
    field in labels
      ? { name: field, label: labels[field as keyof typeof labels], message }
      : { name: 'systolicMmhg', label: t`Measurements`, message };

  async function send(): Promise<void> {
    if (busy.current) return;
    setFailure(undefined);
    setNotice(undefined);
    const problems = vitalSignsProblems(typed).map(({ field, message }) =>
      entryFor(field, message),
    );
    const measured = when === 'earlier' ? measuredAtFor({ time, timeZone }) : undefined;
    if (measured && 'problem' in measured) problems.push(entryFor(TIME_NAME, measured.problem));
    if (problems.length > 0) {
      show(problems);
      return;
    }
    show([]);
    const measurements = toMeasurements(typed);
    const body = {
      ...measurements,
      ...(measured && 'iso' in measured && { measuredAt: measured.iso }),
    };
    busy.current = true;
    setSending(true);
    try {
      await action((idempotencyKey) =>
        writes.recordVitalSigns({
          body,
          idempotencyKey,
          notSaved: [{ label: t`Vital signs`, text: asText(measurements) }],
        }),
      );
      onClose();
    } catch (error) {
      if (error instanceof WriteNotSent) {
        setNotice(
          t`An earlier change to this consultation was not saved. Press Save vital signs again.`,
        );
        return;
      }
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => entryFor(detail.field, messageForFieldError(detail))),
        );
      } else if (apiError.code === 'CONFLICT') {
        setNotice(t`A consultation can have at most 20 sets of vital signs.`);
      } else {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  const number = (field: VitalSignField, decimal: boolean) => (
    <TextField
      name={field}
      label={labels[field]}
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={typed[field]}
      error={errors[field]}
      onChange={(event) => {
        setTyped((current) => ({ ...current, [field]: event.target.value }));
      }}
    />
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Record vital signs`}
      description={t`Enter what was measured; leave the rest empty.`}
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
            {t`Save vital signs`}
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
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-label font-semibold">{t`Blood pressure`}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {number('systolicMmhg', false)}
            {number('diastolicMmhg', false)}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          {number('heartRateBpm', false)}
          {number('respiratoryRate', false)}
          {number('temperatureC', true)}
          {number('oxygenSaturationPct', false)}
          {number('weightKg', true)}
          {number('heightCm', true)}
        </div>
        <RadioGroup
          legend={t`When was this measured?`}
          options={[
            { value: 'now', label: t`Now` },
            { value: 'earlier', label: t`Earlier today` },
          ]}
          value={when}
          onChange={(value) => {
            setWhen(value === 'earlier' ? 'earlier' : 'now');
          }}
        />
        {when === 'earlier' && (
          <TimeField
            legend={labels.measuredAt}
            hint={t`Today, in the branch’s time.`}
            value={time}
            onChange={setTime}
            minuteStep={1}
            name={TIME_NAME}
            error={errors[TIME_NAME]}
          />
        )}
      </form>
    </Dialog>
  );
}

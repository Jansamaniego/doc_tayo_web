import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { TextArea, TextField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import type { Encounter } from '@/features/consultations/api/encounters.ts';
import { Section } from '@/features/consultations/record/RecordSections.tsx';
import type { ConsultationWrites } from '@/features/consultations/record/use-consultation-writes.ts';
import { WriteNotSent } from '@/features/consultations/write-queue.ts';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import {
  bodyFrom,
  emptyMedicine,
  formFieldOf,
  hasChanges,
  LIMITS,
  MAX_MEDICINES,
  problemsIn,
  typedText,
  valuesFrom,
  type MedicinePart,
  type PrescriptionValues,
  type Problem,
} from './prescription-form-values.ts';

/** Refusals after which the page already shows why: the record was read again (P10-50). */
const SHOWN_BY_THE_PAGE = ['RECORD_FINALIZED', 'VERSION_CONFLICT'];

/**
 * The prescription of a draft (P10-48 to P10-50): medicines in print order, notes, an explicit save
 * and a remove, both through the consultation's write queue. What is not saved stops signing and
 * leaving, and is kept to copy if the consultation is signed meanwhile.
 */
export function PrescriptionEditor({
  encounter,
  writes,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const saved = encounter.prescription;
  const savedValues = useMemo(() => valuesFrom(saved), [saved]);
  // null: the form shows what is saved; otherwise what the person is typing.
  const [edits, setEdits] = useState<PrescriptionValues | null>(null);
  const values = edits ?? savedValues;
  const dirty = hasChanges({ values, saved });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<ApiError>();
  const [sending, setSending] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Print was pressed with unsaved changes: the printout is the saved prescription.
  const [askedToSave, setAskedToSave] = useState(false);
  const busy = useRef(false);
  const container = useRef<HTMLDivElement>(null);
  // Where focus goes after the next render (a new, moved or removed medicine): the first that exists.
  const focusNext = useRef<string[]>([]);
  useEffect(() => {
    if (focusNext.current.length === 0) return;
    const target = focusNext.current
      .map((selector) => container.current?.querySelector<HTMLElement>(selector))
      .find((element) => element);
    focusNext.current = [];
    target?.focus();
  });

  const partLabels: Record<MedicinePart, string> = {
    genericName: t`Generic name`,
    brandName: t`Brand name`,
    strength: t`Strength`,
    dosageForm: t`Form`,
    quantity: t`Quantity`,
    instructions: t`Instructions`,
    duration: t`Duration`,
  };
  const hints: Partial<Record<MedicinePart, string>> = {
    strength: t`For example: 500 mg`,
    dosageForm: t`For example: capsule`,
    quantity: t`For example: #21`,
    instructions: t`For example: One capsule three times a day`,
    duration: t`For example: 7 days`,
  };
  const notesLabel = t`Notes`;

  // The page asks the prescription, like every field, whether something is not saved yet.
  const latest = useRef({ values, dirty });
  useEffect(() => {
    latest.current = { values, dirty };
  });
  const label = t`Prescription`;
  const { register } = writes;
  useEffect(
    () =>
      register({
        flush: () => Promise.resolve(),
        hasUnsaved: () => latest.current.dirty,
        unsaved: () =>
          latest.current.dirty ? { label, text: typedText(latest.current.values) } : undefined,
      }),
    [register, label],
  );

  function labelOf(field: string): string {
    if (field === 'notes') return notesLabel;
    const match = /^items\.(\d+)\.(\w+)$/.exec(field);
    const part = match?.[2] as MedicinePart | undefined;
    if (!match || !part || !(part in partLabels)) return label;
    const number = Number(match[1]) + 1;
    const partLabel = partLabels[part];
    return t`Medicine ${number}: ${partLabel}`;
  }

  function messageOf(problem: Problem): string {
    if (problem.kind === 'too-long') {
      const limit = problem.limit;
      return t`At most ${limit} characters.`;
    }
    return problem.part === 'genericName' ? t`Enter the generic name.` : t`Enter how to take it.`;
  }

  function show(problems: { field: string; message: string }[]): void {
    setErrors(Object.fromEntries(problems.map(({ field, message }) => [field, message])));
    setSummary(
      problems.map(({ field, message }) => ({ name: field, label: labelOf(field), message })),
    );
    setAttempt((count) => count + 1);
  }

  function update(change: (current: PrescriptionValues) => PrescriptionValues): void {
    setEdits(change(values));
  }

  function setPart({ index, part, value }: { index: number; part: MedicinePart; value: string }) {
    update((current) => ({
      ...current,
      rows: current.rows.map((row, at) => (at === index ? { ...row, [part]: value } : row)),
    }));
  }

  function addMedicine(): void {
    const added = emptyMedicine();
    focusNext.current = [`[name="items.${String(values.rows.length)}.genericName"]`];
    update((current) => ({ ...current, rows: [...current.rows, added] }));
  }

  function move({ index, by }: { index: number; by: -1 | 1 }): void {
    const row = values.rows[index];
    if (!row) return;
    const same = by === -1 ? 'up' : 'down';
    const other = by === -1 ? 'down' : 'up';
    focusNext.current = [
      `[data-row="${row.key}"][data-action="${same}"]`,
      `[data-row="${row.key}"][data-action="${other}"]`,
    ];
    update((current) => {
      const rows = [...current.rows];
      const [moved] = rows.splice(index, 1);
      if (!moved) return current;
      rows.splice(index + by, 0, moved);
      return { ...current, rows };
    });
  }

  function removeMedicine(index: number): void {
    focusNext.current = ['[data-action="add"]', `[name="items.0.genericName"]`];
    update((current) => ({ ...current, rows: current.rows.filter((_, at) => at !== index) }));
  }

  async function send({
    write,
    done,
    rereadOn = [],
  }: {
    write: () => Promise<unknown>;
    done: string;
    /** More refusals after which the record was read again. */
    rereadOn?: string[];
  }): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setNotice(undefined);
    setFailure(undefined);
    try {
      await write();
      setEdits(null);
      show([]);
      notify.success(done);
    } catch (error) {
      if (error instanceof WriteNotSent) {
        setNotice(t`An earlier change to this consultation was not saved. Try again.`);
        return;
      }
      const apiError = asApiError(error);
      if (apiError.code === 'VALIDATION_FAILED' && apiError.details.length > 0) {
        show(
          apiError.details.map((detail) => ({
            field: formFieldOf(detail.field),
            message: messageForFieldError(detail),
          })),
        );
      } else if (![...SHOWN_BY_THE_PAGE, ...rereadOn].includes(apiError.code)) {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  function save(): void {
    const problems = problemsIn(values);
    show(problems.map((problem) => ({ field: problem.field, message: messageOf(problem) })));
    if (problems.length > 0) return;
    void send({
      write: () => writes.savePrescription(bodyFrom(values)),
      done: t`Prescription saved.`,
    });
  }

  if (values.rows.length === 0) {
    return (
      <Section title={label}>
        <p className="text-ink-muted">{t`No prescription`}</p>
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              focusNext.current = ['[name="items.0.genericName"]'];
              setEdits({ rows: [emptyMedicine()], notes: '' });
            }}
          >
            {t`Write a prescription`}
          </Button>
        </div>
      </Section>
    );
  }

  const last = values.rows.length - 1;
  return (
    <Section title={label}>
      <div ref={container} className="flex flex-col gap-6">
        <FormErrorSummary errors={summary} focusKey={attempt} />
        {notice && <Alert variant="warning">{notice}</Alert>}
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        {askedToSave && dirty && (
          <Alert variant="warning">
            {t`Save the prescription first. The printout shows what is saved.`}
          </Alert>
        )}
        <p className="text-ink-secondary">
          {t`Medicines are printed in this order. Drug names are not checked against the patient’s allergies.`}
        </p>
        {values.rows.map((row, index) => {
          const number = index + 1;
          return (
            <fieldset
              key={row.key}
              className="flex flex-col gap-4 rounded-md border border-divider p-4"
            >
              <legend className="px-1 font-bold">{t`Medicine ${number}`}</legend>
              {(Object.keys(partLabels) as MedicinePart[]).map((part) => {
                const name = `items.${String(index)}.${part}`;
                return (
                  <TextField
                    key={part}
                    name={name}
                    label={partLabels[part]}
                    hint={hints[part]}
                    optional={part !== 'genericName' && part !== 'instructions'}
                    autoComplete="off"
                    value={row[part]}
                    error={errors[name]}
                    onChange={(event) => {
                      setPart({ index, part, value: event.target.value });
                    }}
                  />
                );
              })}
              <div className="flex flex-wrap gap-3">
                {index > 0 && (
                  <Button
                    variant="secondary"
                    data-row={row.key}
                    data-action="up"
                    onClick={() => {
                      move({ index, by: -1 });
                    }}
                  >
                    {t`Move up`} <span className="sr-only">{t`medicine ${number}`}</span>
                  </Button>
                )}
                {index < last && (
                  <Button
                    variant="secondary"
                    data-row={row.key}
                    data-action="down"
                    onClick={() => {
                      move({ index, by: 1 });
                    }}
                  >
                    {t`Move down`} <span className="sr-only">{t`medicine ${number}`}</span>
                  </Button>
                )}
                {values.rows.length > 1 && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      removeMedicine(index);
                    }}
                  >
                    {t`Remove`} <span className="sr-only">{t`medicine ${number}`}</span>
                  </Button>
                )}
              </div>
            </fieldset>
          );
        })}
        {values.rows.length >= MAX_MEDICINES ? (
          <p>{t`A prescription can have at most 30 medicines.`}</p>
        ) : (
          <div>
            <Button variant="secondary" data-action="add" onClick={addMedicine}>
              {t`Add medicine`}
            </Button>
          </div>
        )}
        <TextArea
          name="notes"
          label={notesLabel}
          hint={t`Printed below the medicines, for example a follow-up date.`}
          optional
          countFrom={LIMITS.notes - 100}
          value={values.notes}
          error={errors.notes}
          onChange={(event) => {
            update((current) => ({ ...current, notes: event.target.value }));
          }}
        />
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" loading={sending} loadingText={t`Saving…`} onClick={save}>
            {t`Save prescription`}
          </Button>
          {(dirty || (edits !== null && !saved)) && (
            <Button
              variant="tertiary"
              onClick={() => {
                setEdits(null);
                show([]);
              }}
            >
              {t`Discard changes`}
            </Button>
          )}
          {saved &&
            (dirty ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setAskedToSave(true);
                }}
              >
                {t`Print prescription`}
              </Button>
            ) : (
              <AppButtonLink
                href={`/consultations/${encounter.id}/prescription`}
                variant="secondary"
              >
                {t`Print prescription`}
              </AppButtonLink>
            ))}
          {saved && (
            <Button
              variant="danger-secondary"
              onClick={() => {
                setRemoving(true);
              }}
            >
              {t`Remove prescription`}
            </Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={t`Remove this prescription?`}
        description={t`It is removed from this consultation.`}
        confirmLabel={t`Remove prescription`}
        onConfirm={() => {
          // Removed meanwhile: the record was read again and shows it.
          void send({
            write: () => writes.removePrescription(),
            done: t`Prescription removed.`,
            rereadOn: ['NOT_FOUND'],
          });
        }}
      />
    </Section>
  );
}

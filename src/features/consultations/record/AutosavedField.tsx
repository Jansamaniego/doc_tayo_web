import { useLingui } from '@lingui/react/macro';
import { useEffect, useState } from 'react';

import { messageForError, messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, isApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { TextArea } from '@/design-system/components/text-fields.tsx';
import { formatTime } from '@/lib/datetime/index.ts';

import type { Encounter } from '../api/encounters.ts';
import { useAutosave, type AutosaveStatus } from '../use-autosave.ts';
import { WriteNotSent } from '../write-queue.ts';
import { Section } from './RecordSections.tsx';
import type { ConsultationWrites } from './use-consultation-writes.ts';

/** The texts of a consultation that save themselves. */
export type SavedText = keyof Pick<
  Encounter,
  'chiefComplaint' | 'subjective' | 'objective' | 'assessment' | 'plan'
>;

/** Why the last save failed, in words; undefined when the field itself says it. */
function useFailureReason(): (error: unknown) => string | undefined {
  const { t } = useLingui();
  return (error) => {
    if (error instanceof WriteNotSent)
      return t`An earlier change to this consultation was not saved.`;
    const apiError = asApiError(error);
    switch (apiError.code) {
      case 'VALIDATION_FAILED':
        return undefined;
      case 'VERSION_CONFLICT':
        return t`Someone else changed this consultation. Check what changed, then save again.`;
      case 'FORBIDDEN':
        return t`You cannot change this part of the consultation.`;
      default:
        return messageForError(apiError);
    }
  };
}

function SaveState({
  status,
  timeZone,
  onSaveAgain,
}: {
  status: AutosaveStatus;
  timeZone: string;
  onSaveAgain: () => void;
}) {
  const { t } = useLingui();
  const reasonFor = useFailureReason();
  let text = '';
  if (status.kind === 'saving') text = t`Saving…`;
  if (status.kind === 'saved') {
    const time = formatTime({ iso: status.at, timeZone });
    text = t`Saved at ${time}`;
  }
  if (status.kind === 'failed') text = t`Not saved`;
  const reason = status.kind === 'failed' ? reasonFor(status.error) : undefined;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-target flex-wrap items-center gap-3">
        <p
          role="status"
          className={status.kind === 'failed' ? 'font-semibold' : 'text-ink-secondary'}
        >
          {text}
        </p>
        {status.kind === 'failed' && (
          <Button variant="secondary" onClick={onSaveAgain}>
            {t`Save again`}
          </Button>
        )}
      </div>
      {reason && <p>{reason}</p>}
    </div>
  );
}

/**
 * One text of a draft that saves itself (P10-8), on its own: only its field is sent. It keeps what
 * was typed on any failure; after "someone else saved first" it keeps the person's text if they
 * changed it, and takes the newer one if not (P10-9).
 */
export function AutosavedField({
  field,
  label,
  hint,
  maxLength,
  countFrom,
  encounter,
  writes,
  timeZone,
}: {
  field: SavedText;
  label: string;
  hint: string;
  maxLength: number;
  /** The count appears only from this many characters. */
  countFrom?: number;
  encounter: Encounter;
  writes: ConsultationWrites;
  timeZone: string;
}) {
  const [fieldError, setFieldError] = useState<string>();
  const autosave = useAutosave({
    saved: encounter[field],
    save: async (value) => {
      setFieldError(undefined);
      try {
        await writes.save({ [field]: value });
      } catch (error) {
        if (isApiError(error) && error.code === 'VALIDATION_FAILED') {
          const detail = error.details.find((item) => item.field === field);
          setFieldError(detail ? messageForFieldError(detail) : messageForError(error));
        }
        throw error;
      }
    },
  });
  const { register } = writes;
  const { flush, hasUnsaved, unsavedText } = autosave;
  useEffect(
    () =>
      register({
        flush,
        hasUnsaved,
        unsaved: () => {
          const text = unsavedText();
          return text === undefined ? undefined : { label, text };
        },
      }),
    [register, flush, hasUnsaved, unsavedText, label],
  );

  return (
    <Section title={label}>
      <TextArea
        label={label}
        hint={hint}
        maxLength={maxLength}
        countFrom={countFrom}
        value={autosave.text}
        error={fieldError}
        onChange={(event) => {
          autosave.change(event.target.value);
        }}
        onBlur={autosave.blur}
      />
      <SaveState status={autosave.status} timeZone={timeZone} onSaveAgain={autosave.saveAgain} />
    </Section>
  );
}

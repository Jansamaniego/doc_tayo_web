import { useLingui } from '@lingui/react/macro';

import { ChangedMeanwhile } from '@/lib/changed-meanwhile.tsx';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';

import { displayPhone } from '../phone-display.ts';
import type { PatientValues } from './patient-form-values.ts';

/** The form's text fields, and the reminder opt-out, which only the edit form has. */
type ConflictField = keyof PatientValues | 'appointmentRemindersOptOut';

export interface TheirChange {
  field: ConflictField;
  before: string;
  now: string;
  /** The person changed this field too, to something else: their value is on the form. */
  alsoMine: boolean;
}

/** What someone else saved to this patient meanwhile (P6-7). */
export function VersionConflictNotice({
  changes,
  labels,
}: {
  changes: TheirChange[];
  labels: Record<keyof PatientValues, string>;
}) {
  const { t } = useLingui();

  function words({ field, value }: { field: ConflictField; value: string }): string {
    if (field === 'appointmentRemindersOptOut') {
      return value === 'true' ? t`Do not send` : t`Send`;
    }
    if (value === '') return t`Not recorded`;
    if (field === 'birthDate') return formatPlainDate({ date: value, style: 'medium' });
    if (field === 'phone' || field === 'guardianPhone') return displayPhone(value);
    if (field === 'sex') {
      return { female: t`Female`, male: t`Male`, unknown: t`Not recorded` }[
        value as PatientValues['sex']
      ];
    }
    return value;
  }

  return (
    <ChangedMeanwhile
      title={t`Someone else saved changes to this patient while you were editing`}
      unchanged={t`None of the fields below changed, but the record did (for example it was archived or restored). Check it, then press Save again.`}
      changes={changes.map(({ field, before, now, alsoMine }) => ({
        key: field,
        label: field === 'appointmentRemindersOptOut' ? t`Appointment reminders` : labels[field],
        was: words({ field, value: before }),
        is: words({ field, value: now }),
        alsoMine,
      }))}
    />
  );
}

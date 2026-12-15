import { useLingui } from '@lingui/react/macro';

import type { Encounter } from '../api/encounters.ts';
import { AutosavedField, type SavedText } from '../record/AutosavedField.tsx';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';

const MAX_LENGTH = 20_000;
/** A note is long: its count appears only near the limit. */
const COUNT_FROM = 18_000;

/** The four notes of a draft, for whoever documents (`encounters.document`), each saving itself. */
export function SoapNotes({
  encounter,
  writes,
  timeZone,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
  timeZone: string;
}) {
  const { t } = useLingui();
  const notes: { field: SavedText; label: string; hint: string }[] = [
    { field: 'subjective', label: t`Subjective`, hint: t`What the patient reports.` },
    { field: 'objective', label: t`Objective`, hint: t`What you find on examination.` },
    { field: 'assessment', label: t`Assessment`, hint: t`Your diagnosis or impression.` },
    { field: 'plan', label: t`Plan`, hint: t`Treatment, advice and follow-up.` },
  ];
  return notes.map(({ field, label, hint }) => (
    <AutosavedField
      key={field}
      field={field}
      label={label}
      hint={hint}
      maxLength={MAX_LENGTH}
      countFrom={COUNT_FROM}
      encounter={encounter}
      writes={writes}
      timeZone={timeZone}
    />
  ));
}

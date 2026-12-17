import type { Encounter } from '@/features/consultations/api/encounters.ts';
import type { ConsultationWrites } from '@/features/consultations/record/use-consultation-writes.ts';

import { PrescriptionEditor } from './PrescriptionEditor.tsx';
import { PrescriptionView } from './PrescriptionView.tsx';

/**
 * The consultation's prescription: the editor for whoever may write it while a draft, otherwise the
 * text (none at all when there is no prescription to read).
 */
export function PrescriptionSection({
  encounter,
  writes,
  editable,
  timeZone,
}: {
  encounter: Encounter;
  writes: ConsultationWrites;
  /** A draft, and the person has `encounters.document`. */
  editable: boolean;
  timeZone: string;
}) {
  if (editable) return <PrescriptionEditor encounter={encounter} writes={writes} />;
  if (!encounter.prescription) return null;
  // A voided consultation's prescription cannot be printed (the API answers 409).
  const printHref =
    encounter.status === 'voided' ? undefined : `/consultations/${encounter.id}/prescription`;
  return (
    <PrescriptionView
      prescription={encounter.prescription}
      timeZone={timeZone}
      printHref={printHref}
    />
  );
}

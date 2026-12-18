import { useSession } from '@/api/session/session-store.ts';
import type { Encounter } from '@/features/consultations/api/encounters.ts';
import type { ConsultationWrites } from '@/features/consultations/record/use-consultation-writes.ts';

import { can } from '@/lib/permissions.ts';

import { SendPrescription } from '../sharing/SendPrescription.tsx';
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
  const session = useSession();
  if (editable) return <PrescriptionEditor encounter={encounter} writes={writes} />;
  if (!encounter.prescription) return null;
  const { prescriptionNumber } = encounter.prescription;
  // Only an issued prescription can be sent, by someone who reads consultations (PS-1).
  const sendable =
    encounter.status === 'finalized' &&
    prescriptionNumber !== null &&
    session.status === 'signed-in' &&
    can(session.permissions, 'encounters.read');
  // A voided consultation's prescription cannot be printed (the API answers 409).
  const printHref =
    encounter.status === 'voided' ? undefined : `/consultations/${encounter.id}/prescription`;
  return (
    <PrescriptionView
      prescription={encounter.prescription}
      timeZone={timeZone}
      printHref={printHref}
    >
      {sendable && (
        <SendPrescription
          encounterId={encounter.id}
          patientId={encounter.patient.id}
          prescriptionNumber={prescriptionNumber}
          timeZone={timeZone}
        />
      )}
    </PrescriptionView>
  );
}

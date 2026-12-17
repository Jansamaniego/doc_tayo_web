import { useLingui } from '@lingui/react/macro';
import { useEffect, useRef } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { useBranchTimeZone } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { formatDate } from '@/lib/datetime/index.ts';
import { PrescriptionView } from '@/features/prescriptions/editor/PrescriptionView.tsx';

import { useEncounter, type Encounter } from '../api/encounters.ts';
import { isConsultationNotFound } from '../record/ConsultationNotFound.tsx';
import {
  Amendments,
  ChiefComplaint,
  Diagnoses,
  Notes,
  PastVisit,
  useMoment,
  VitalSigns,
} from '../record/RecordSections.tsx';

function Parts({
  record,
  timeZone,
  clinicZone,
}: {
  record: Encounter;
  timeZone: string;
  clinicZone: string;
}) {
  const { t } = useLingui();
  const moment = useMoment(timeZone);
  const date = formatDate({ iso: record.startedAt, timeZone, style: 'medium' });
  const signedOn = record.finalizedAt ? moment(record.finalizedAt) : undefined;
  const signedBy = record.finalizedBy?.fullName ?? '';
  const heading = useRef<HTMLHeadingElement>(null);
  // The person asked for this record: take them to it.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <h3 ref={heading} tabIndex={-1} className="text-body-lg font-bold">
        {t`Consultation of ${date}`}
      </h3>
      {signedOn && <p className="font-semibold">{t`Signed by ${signedBy} on ${signedOn}`}</p>}
      {timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
      <PastVisit date={date}>
        <ChiefComplaint encounter={record} />
        <VitalSigns encounter={record} timeZone={timeZone} />
        <Notes encounter={record} />
        <Diagnoses encounter={record} />
        {record.prescription && (
          <PrescriptionView prescription={record.prescription} timeZone={timeZone} />
        )}
        <Amendments encounter={record} timeZone={timeZone} />
      </PastVisit>
    </div>
  );
}

/** Waits for that visit's branch: no time is shown until its zone is known. */
function InItsBranch({ record }: { record: Encounter }) {
  const { t } = useLingui();
  const clinic = useClinicProfile();
  const timeZone = useBranchTimeZone(record.branchId);
  if (!timeZone || !clinic.data) return <LoadingState label={t`Loading the consultation…`} />;
  return <Parts record={record} timeZone={timeZone} clinicZone={clinic.data.timezone} />;
}

/**
 * A past consultation read in place, read-only (P10-24). Mounting it is one logged read; nothing of
 * it is kept once it is hidden. It never touches the open record or its writes.
 */
export function PastRecord({ encounterId }: { encounterId: string }) {
  const { t } = useLingui();
  const record = useEncounter(encounterId);
  if (record.data) return <InItsBranch record={record.data} />;
  if (record.isPending) return <LoadingState label={t`Loading the consultation…`} />;
  const error = asApiError(record.error);
  return (
    <ErrorState
      message={messageForError(error)}
      requestId={error.requestId}
      // A 500 can mean the read could not be logged: tried again only when asked.
      onRetry={
        isConsultationNotFound(error)
          ? undefined
          : () => {
              void record.refetch();
            }
      }
    />
  );
}

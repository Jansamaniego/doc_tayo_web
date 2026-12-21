import { useLingui } from '@lingui/react/macro';

import type { ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { SaveFailure, type OpenedClinic } from '@/lib/opened-clinic.tsx';

import { useFreshAppointment } from '../api/appointments.ts';

/** Answers that mean the screen was out of date: someone else got there first. */
export const isStale = (error: ApiError): boolean =>
  error.code === 'VERSION_CONFLICT' || error.code === 'CONFLICT';

/** What the appointment is now, read again: the row it was pressed on may have left the list. */
function StatusNow({ appointmentId }: { appointmentId: string }) {
  const appointment = useFreshAppointment(appointmentId);
  return appointment.data && appointment.isFetchedAfterMount ? (
    <p className="mt-2">
      <RecordStatus kind="appointment" status={appointment.data.status} />
    </p>
  ) : null;
}

/** Why a status button did not do what it says. Stays until closed or another button is pressed. */
export function ActionProblem({
  error,
  appointmentId,
  patientName,
  clinic,
  onDismiss,
}: {
  error: ApiError;
  appointmentId: string;
  patientName: string;
  clinic: OpenedClinic;
  onDismiss: () => void;
}) {
  const { t } = useLingui();
  const stale = isStale(error);
  if (!stale && error.code !== 'NOT_FOUND') {
    return <SaveFailure error={error} openedIn={clinic} />;
  }
  return (
    <div data-testid="action-problem">
      <Alert variant="warning" title={patientName} onDismiss={onDismiss}>
        {stale ? (
          <>
            <p>{t`This appointment was changed by someone else. Here is what it shows now.`}</p>
            <StatusNow appointmentId={appointmentId} />
          </>
        ) : (
          t`We could not find this appointment.`
        )}
      </Alert>
    </div>
  );
}

import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useRef } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { StatusPill } from '@/design-system/components/badge.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { EmptyState } from '@/design-system/components/state-views.tsx';
import { useMediaQuery } from '@/design-system/components/use-media-query.ts';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { useSession } from '@/api/session/session-store.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

import { AppointmentButtons } from '../actions/AppointmentButtons.tsx';
import { useStatusActions } from '../actions/use-status-actions.tsx';
import { useDayAppointments, type Appointment, type DayFilters } from '../api/appointments.ts';
import { appointmentTime } from '../appointment-time.ts';
import { PatientName, PractitionerName } from '../AppointmentPeople.tsx';
import { StatusLabel } from '../StatusLabel.tsx';

/** The appointments of the chosen day, as filtered. */
export function DayList({
  filters,
  timeZone,
  filterNames,
  onShowAll,
}: {
  filters: DayFilters;
  timeZone: string;
  /** What narrows the list, for an empty one; none when everything is shown. */
  filterNames: string[];
  onShowAll: () => void;
}) {
  const { t } = useLingui();
  const day = useDayAppointments(filters);
  const list = useRef<HTMLDivElement>(null);
  const actions = useStatusActions({ focusTarget: list });
  const session = useSession();
  const mayStartConsultations =
    session.status === 'signed-in' && can(session.permissions, 'encounters.intake');
  // The columns and their buttons need about 1280 px; narrower screens get one card per appointment.
  const wide = useMediaQuery('(min-width: 80em)');

  const columns = [
    {
      id: 'time',
      header: t`Time`,
      cell: (row: Appointment) => {
        const { shown, spoken } = appointmentTime({ appointment: row, timeZone });
        return (
          <AppLink href={`/appointments/${row.id}`}>
            <span aria-hidden="true" className="whitespace-nowrap">
              {shown}
            </span>
            <span className="sr-only">{`${spoken}, ${patientFullName(row.patient)}`}</span>
          </AppLink>
        );
      },
    },
    {
      id: 'patient',
      header: t`Patient`,
      cell: (row: Appointment) => (
        <span className="flex flex-col">
          <PatientName patient={row.patient} />
          <span className="text-small text-ink-muted">{row.patient.patientNumber}</span>
        </span>
      ),
    },
    {
      id: 'practitioner',
      header: t`Practitioner`,
      cell: (row: Appointment) => <PractitionerName practitioner={row.practitioner} />,
    },
    {
      id: 'visit',
      header: t`Service and purpose`,
      cell: (row: Appointment) => (
        <span className="flex flex-col">
          <span>{row.service?.name ?? t`No service`}</span>
          <span className="text-small text-ink-muted">{row.reason ?? t`Not given`}</span>
        </span>
      ),
    },
    {
      id: 'status',
      header: t`Status`,
      cell: (row: Appointment) => (
        <span className="flex flex-wrap gap-2">
          <StatusLabel status={row.status} />
          {row.kind === 'walk_in' && <StatusPill status="neutral">{t`Walk-in`}</StatusPill>}
        </span>
      ),
    },
  ];

  const filterList = filterNames.join(', ');
  const empty =
    filterNames.length === 0 ? (
      <EmptyState title={t`No appointments on this day`} />
    ) : (
      <EmptyState
        title={t`No appointments on this day`}
        description={t`Showing: ${filterList}.`}
        action={
          <Button variant="secondary" onClick={onShowAll}>
            {t`Show all`}
          </Button>
        }
      />
    );
  const retry = (): void => {
    void day.refetch();
  };
  const failure = day.isError ? asApiError(day.error) : undefined;

  return (
    <div
      ref={list}
      role="group"
      aria-label={t`Appointments of the day`}
      tabIndex={-1}
      className="flex flex-col gap-3"
    >
      {actions.feedback}
      <p role="status" className="sr-only">
        {day.data &&
          plural(day.data.length, {
            one: '# appointment found',
            other: '# appointments found',
          })}
      </p>
      {/* A list already read stays on screen: a failed refresh must not blank the front desk. */}
      {failure && day.data && (
        <Alert
          variant="warning"
          action={
            <Button variant="secondary" onClick={retry}>
              {t`Try again`}
            </Button>
          }
        >
          {t`We could not refresh this list. It may be out of date.`}
        </Alert>
      )}
      <DataTable
        caption={t`Appointments`}
        layout={wide ? 'table' : 'cards'}
        columns={columns}
        rows={day.data ?? []}
        rowKey={(row) => row.id}
        rowActions={
          actions.may || mayStartConsultations
            ? (row) => (
                <AppointmentButtons appointment={row} timeZone={timeZone} actions={actions} />
              )
            : undefined
        }
        loading={day.isPending ? t`Loading appointments…` : undefined}
        empty={empty}
        error={
          failure && !day.data
            ? { message: messageForError(failure), requestId: failure.requestId, onRetry: retry }
            : undefined
        }
      />
    </div>
  );
}

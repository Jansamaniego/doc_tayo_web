import { useLingui } from '@lingui/react/macro';
import { useId, useRef, useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { Pagination } from '@/design-system/components/pagination.tsx';
import { EmptyState } from '@/design-system/components/state-views.tsx';
import { Tabs } from '@/design-system/components/tabs.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { branchTimeZone, useBranches } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { formatDate } from '@/lib/datetime/index.ts';
import { can } from '@/lib/permissions.ts';

import { usePatientAppointments, type Appointment } from './api/appointments.ts';
import { appointmentTime } from './appointment-time.ts';
import { PractitionerName } from './AppointmentPeople.tsx';

type VisitTab = 'upcoming' | 'history';

const PAGE_SIZE = 20;
/** The most the API gives at once. */
const ALL_BRANCHES = 100;

function VisitList({
  patientId,
  tab,
  onBeforeChange,
}: {
  patientId: string;
  tab: VisitTab;
  /** Told before another page is asked for, while the current one is still on screen. */
  onBeforeChange: () => void;
}) {
  const { t } = useLingui();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const visits = usePatientAppointments({
    patientId,
    status: tab === 'upcoming' ? 'scheduled' : undefined,
    page,
    pageSize,
  });
  // Deactivated branches too: an old visit may have been at one.
  const branches = useBranches({ status: 'all', pageSize: ALL_BRANCHES });
  const clinic = useClinicProfile();
  const clinicZone = clinic.data?.timezone;

  const branchOf = ({ branchId }: Appointment) =>
    branches.data?.data.find((branch) => branch.id === branchId);

  const columns = [
    {
      id: 'when',
      header: t`When`,
      cell: (row: Appointment) => {
        const timeZone = branchTimeZone({ branch: branchOf(row), clinicZone });
        const href = `/appointments/${row.id}`;
        // No time is shown in a guessed zone.
        if (!timeZone) return <AppLink href={href}>{t`Time not available`}</AppLink>;
        const date = formatDate({ iso: row.startsAt, timeZone, style: 'weekday' });
        const { shown, spoken } = appointmentTime({ appointment: row, timeZone });
        return (
          <AppLink href={href}>
            <span aria-hidden="true">{`${date}, ${shown}`}</span>
            <span className="sr-only">{`${date}, ${spoken}`}</span>
          </AppLink>
        );
      },
    },
    {
      id: 'branch',
      header: t`Branch`,
      cell: (row: Appointment) => {
        const branch = branchOf(row);
        if (!branch) return t`Unknown branch`;
        const ownZone = branch.timezone !== null && branch.timezone !== clinicZone;
        return ownZone ? `${branch.name} (${branch.timezone ?? ''})` : branch.name;
      },
    },
    {
      id: 'practitioner',
      header: t`Practitioner`,
      cell: (row: Appointment) => <PractitionerName practitioner={row.practitioner} />,
    },
    {
      id: 'service',
      header: t`Service`,
      cell: (row: Appointment) => row.service?.name ?? t`No service`,
    },
    {
      id: 'reason',
      header: t`Purpose of visit`,
      cell: (row: Appointment) => row.reason ?? t`Not given`,
    },
    {
      id: 'status',
      header: t`Status`,
      cell: (row: Appointment) => <RecordStatus kind="appointment" status={row.status} />,
    },
  ];

  const failed = [visits, branches, clinic].find((query) => query.isError && !query.data);

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        caption={t`Visits`}
        // The patient page is a narrow column: cards on every screen.
        layout="cards"
        columns={columns}
        rows={visits.data?.data ?? []}
        rowKey={(row) => row.id}
        loading={
          visits.isPending || branches.isPending || clinic.isPending
            ? t`Loading visits…`
            : undefined
        }
        empty={<EmptyState title={tab === 'upcoming' ? t`No upcoming visits` : t`No visits yet`} />}
        error={
          failed
            ? {
                message: messageForError(asApiError(failed.error)),
                requestId: asApiError(failed.error).requestId,
                onRetry: () => {
                  void failed.refetch();
                },
              }
            : undefined
        }
      />
      {visits.data && (
        <Pagination
          meta={visits.data.meta}
          onPageChange={(next) => {
            onBeforeChange();
            setPage(next);
          }}
          onPageSizeChange={(size) => {
            onBeforeChange();
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

/** A patient's visits on their page, at every branch (plans/09-appointments.md, P9-24). */
export function PatientVisits({ patientId }: { patientId: string }) {
  const { t } = useLingui();
  const heading = useId();
  const session = useSession();
  const [tab, setTab] = useState<VisitTab>('upcoming');
  const area = useRef<HTMLDivElement>(null);
  const [heldHeight, setHeldHeight] = useState<number>();
  // The list is empty while it loads, and one tab is often shorter than the other. A page that gets
  // shorter is scrolled back by the browser, so the area never gets shorter than what was just shown.
  const holdHeight = (): void => {
    setHeldHeight(area.current?.offsetHeight);
  };
  if (session.status !== 'signed-in' || !can(session.permissions, 'appointments.read')) {
    return null;
  }
  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id={heading} className="text-h3">
        {t`Visits`}
      </h2>
      {/* Set through the style object, which the Content-Security-Policy allows. */}
      <div ref={area} data-testid="visits-area" style={{ minHeight: heldHeight }}>
        <Tabs
          label={t`Which visits`}
          value={tab}
          onValueChange={(value) => {
            holdHeight();
            setTab(value === 'history' ? 'history' : 'upcoming');
          }}
          tabs={(['upcoming', 'history'] as const).map((value) => ({
            value,
            label: value === 'upcoming' ? t`Upcoming` : t`History`,
            content: <VisitList patientId={patientId} tab={value} onBeforeChange={holdHeight} />,
          }))}
        />
      </div>
    </section>
  );
}

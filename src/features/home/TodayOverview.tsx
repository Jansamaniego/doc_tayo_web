import { useLingui } from '@lingui/react/macro';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Card } from '@/design-system/components/card.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { useDayAppointments, type Appointment } from '@/features/appointments/api/appointments.ts';
import { PatientName } from '@/features/appointments/AppointmentPeople.tsx';
import { branchTimeZone, useBranches, type Branch } from '@/features/clinic/api/branches.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { formatTime, todayInZone } from '@/lib/datetime/index.ts';
import { readPreference } from '@/lib/preferences.ts';
import { useNow } from '@/lib/use-now.ts';

/** The most the API gives at once, as in the day view. */
const ALL_BRANCHES = 100;

/**
 * "Up next" and "Today" on Home (plans/17-ui-revamp.md §4, Q4): today's list of the branch the day
 * view would open, read with the same request. A practitioner sees their own day.
 */
export function TodayOverview({ clinicZone }: { clinicZone: string }) {
  const { t } = useLingui();
  const branches = useBranches({ pageSize: ALL_BRANCHES });
  if (branches.isError) {
    const error = asApiError(branches.error);
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void branches.refetch();
        }}
      />
    );
  }
  if (!branches.data) return <LoadingState label={t`Loading today…`} variant="record" />;
  const remembered = readPreference('lastBranchId');
  const list = branches.data.data;
  const branch = list.find((item) => item.id === remembered) ?? list[0];
  if (!branch) return null;
  return <BranchDay branch={branch} clinicZone={clinicZone} />;
}

function BranchDay({ branch, clinicZone }: { branch: Branch; clinicZone: string }) {
  const { t } = useLingui();
  const session = useSession();
  const now = useNow();
  const timeZone = branchTimeZone({ branch, clinicZone });
  const mine =
    session.status === 'signed-in' && session.practitionerProfileId && session.membershipId
      ? session.membershipId
      : undefined;
  const day = useDayAppointments({
    branchId: branch.id,
    date: todayInZone({ timeZone, now }),
    practitionerMembershipId: mine,
  });

  if (day.isError) {
    const error = asApiError(day.error);
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void day.refetch();
        }}
      />
    );
  }
  if (!day.data) return <LoadingState label={t`Loading today…`} variant="record" />;

  const appointments = day.data;
  const next = appointments.find(
    (item) =>
      (item.status === 'scheduled' || item.status === 'checked_in') &&
      new Date(item.endsAt).getTime() > now.getTime(),
  );
  const count = (statuses: Appointment['status'][]) =>
    appointments.filter((item) => statuses.includes(item.status)).length;
  const figures = [
    { label: t`Booked`, value: appointments.length - count(['cancelled']) },
    { label: t`Checked in`, value: count(['checked_in', 'completed']) },
    { label: t`No-show`, value: count(['no_show']) },
  ];

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section aria-labelledby="up-next-heading" className="flex flex-col gap-3">
        <h2 id="up-next-heading" className="text-h3">{t`Up next`}</h2>
        {next ? (
          <Card padded className="h-full">
            <div className="flex flex-col gap-2">
              <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="num text-h3 font-bold">
                  {formatTime({ iso: next.startsAt, timeZone })}
                </span>
                <span className="text-body-lg font-semibold">
                  <PatientName patient={next.patient} />
                </span>
              </p>
              <p className="text-ink-secondary">
                {next.service
                  ? `${next.practitioner.displayName} · ${next.service.name}`
                  : next.practitioner.displayName}
              </p>
              <p>
                <AppLink href={`/appointments/${next.id}`}>{t`Open appointment`}</AppLink>
              </p>
            </div>
          </Card>
        ) : (
          <EmptyState topic="calendar" title={t`No one else is booked today.`} />
        )}
      </section>
      <section aria-labelledby="today-heading" className="flex flex-col gap-3">
        <h2 id="today-heading" className="text-h3">{t`Today`}</h2>
        <Card padded className="h-full">
          <dl className="flex flex-col gap-3">
            {figures.map(({ label, value }) => (
              <div key={label} className="flex items-baseline gap-4">
                <dd className="num w-12 text-right text-h2 font-bold">{value}</dd>
                <dt className="text-body-lg text-ink-secondary">{label}</dt>
              </div>
            ))}
          </dl>
        </Card>
      </section>
    </div>
  );
}

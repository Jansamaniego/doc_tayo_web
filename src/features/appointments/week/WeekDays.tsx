import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useEffect, useId, useRef, type RefObject } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { patientFullName, patientListName } from '@/features/patients/patient-name.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { toClinicDateTime } from '@/lib/datetime/index.ts';
import { addDays, formatPlainDate } from '@/lib/datetime/plain-date.ts';

import { useWeekAppointments, type Appointment, type WeekFilters } from '../api/appointments.ts';
import { appointmentTime } from '../appointment-time.ts';

function Entry({ appointment, timeZone }: { appointment: Appointment; timeZone: string }) {
  const { short, spoken } = appointmentTime({ appointment, timeZone });
  const { patient, practitioner, status } = appointment;
  return (
    <li className="flex flex-col items-start gap-1 rounded-md border border-divider p-3">
      <AppLink href={`/appointments/${appointment.id}`}>
        <span aria-hidden="true" className="num">
          {short}
        </span>
        <span className="sr-only">{`${spoken}, ${patientFullName(patient)}`}</span>
      </AppLink>
      <span className="break-words font-semibold">{patientListName(patient)}</span>
      <span className="break-words text-small text-ink-secondary">{practitioner.displayName}</span>
      <RecordStatus kind="appointment" status={status} />
    </li>
  );
}

function Day({
  date,
  isToday,
  href,
  appointments,
  timeZone,
  todayRef,
}: {
  /** Set on today's column, so a row that scrolls sideways can bring it into view. */
  todayRef?: RefObject<HTMLElement | null> | undefined;
  date: string;
  isToday: boolean;
  /** The day view of this day. */
  href: string;
  appointments: Appointment[];
  timeZone: string;
}) {
  const { t } = useLingui();
  const heading = useId();
  // A walk-in has no real length: counted, not listed (P9-23).
  const booked = appointments.filter((item) => item.kind === 'scheduled');
  const walkIns = appointments.length - booked.length;
  return (
    <section
      ref={todayRef}
      aria-labelledby={heading}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-divider bg-surface p-3 md:w-64 md:shrink-0 @6xl:w-auto"
    >
      <h3 id={heading} className="text-body-lg font-bold">
        <AppLink href={href}>{formatPlainDate({ date, style: 'weekday' })}</AppLink>
        {isToday && ` · ${t`Today`}`}
      </h3>
      {appointments.length === 0 && <p className="text-ink-muted">{t`No appointments`}</p>}
      {booked.length > 0 && (
        <ul className="flex flex-col gap-2">
          {booked.map((appointment) => (
            <Entry key={appointment.id} appointment={appointment} timeZone={timeZone} />
          ))}
        </ul>
      )}
      {walkIns > 0 && (
        <p className="text-ink-secondary">
          {plural(walkIns, { one: '# walk-in', other: '# walk-ins' })}
        </p>
      )}
    </section>
  );
}

/** Seven days, each a list of its appointments by start time. */
export function WeekDays({
  filters,
  timeZone,
  today,
  dayHref,
}: {
  filters: WeekFilters;
  timeZone: string;
  today: string;
  dayHref: (date: string) => string;
}) {
  const { t } = useLingui();
  const week = useWeekAppointments(filters);
  const row = useRef<HTMLDivElement>(null);
  const todayColumn = useRef<HTMLElement>(null);
  const loaded = week.data !== undefined;
  useEffect(() => {
    const scroller = row.current;
    const column = todayColumn.current;
    if (!loaded || !scroller || !column || scroller.scrollWidth <= scroller.clientWidth) return;
    scroller.scrollLeft = column.offsetLeft - scroller.offsetLeft;
  }, [loaded]);
  const retry = (): void => {
    void week.refetch();
  };

  if (week.isPending) return <LoadingState label={t`Loading appointments…`} />;
  if (!week.data) {
    const error = asApiError(week.error);
    return (
      <ErrorState message={messageForError(error)} requestId={error.requestId} onRetry={retry} />
    );
  }
  // An appointment belongs to the day it starts on, in the branch's zone.
  const dayOf = ({ startsAt }: Appointment): string =>
    toClinicDateTime({ iso: startsAt, timeZone }).date;
  const days = Array.from({ length: 7 }, (_, index) =>
    addDays({ date: filters.from, days: index }),
  );

  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="sr-only">
        {plural(week.data.length, { one: '# appointment found', other: '# appointments found' })}
      </p>
      {week.isError && (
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
      {week.data.length === 0 ? (
        <EmptyState title={t`No appointments this week.`} />
      ) : (
        // Seven equal columns only when the page has room for them; a tablet scrolls the row
        // sideways with today in view, a phone reads the days as a list.
        <div className="@container">
          <div
            data-testid="week-days"
            ref={row}
            className="flex flex-col items-start gap-4 md:flex-row md:overflow-x-auto md:pb-2 @6xl:grid @6xl:grid-cols-7 @6xl:overflow-visible"
          >
            {days.map((date) => (
              <Day
                key={date}
                date={date}
                isToday={date === today}
                todayRef={date === today ? todayColumn : undefined}
                href={dayHref(date)}
                appointments={week.data.filter((item) => dayOf(item) === date)}
                timeZone={timeZone}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

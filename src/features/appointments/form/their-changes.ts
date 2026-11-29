import { t } from '@lingui/core/macro';

import type { OtherChange } from '@/lib/changed-meanwhile.tsx';
import { formatTime, toClinicDateTime } from '@/lib/datetime/index.ts';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';

import type { Appointment } from '../api/appointments.ts';
import type { AppointmentFieldValues } from './AppointmentFields.tsx';

/** What someone else changed between two readings of an appointment, in words (P9-21). */
export function theirChanges({
  before,
  now,
  mine,
  timeZone,
}: {
  before: Appointment;
  now: Appointment;
  /** What the person entered on the form. */
  mine: Partial<AppointmentFieldValues>;
  timeZone: string;
}): OtherChange[] {
  const describe = ({ startsAt, endsAt, practitioner, service, reason }: Appointment) => {
    const start = toClinicDateTime({ iso: startsAt, timeZone });
    const end = toClinicDateTime({ iso: endsAt, timeZone });
    return {
      date: { raw: start.date, words: formatPlainDate({ date: start.date, style: 'medium' }) },
      start: { raw: start.time, words: formatTime({ iso: startsAt, timeZone }) },
      end: { raw: end.time, words: formatTime({ iso: endsAt, timeZone }) },
      practitionerId: { raw: practitioner.membershipId, words: practitioner.displayName },
      serviceId: { raw: service?.id ?? '', words: service?.name ?? t`No service` },
      reason: { raw: reason ?? '', words: reason ?? t`Not given` },
    };
  };
  const labels = {
    date: t`Date`,
    start: t`Start`,
    end: t`End`,
    practitionerId: t`Practitioner`,
    serviceId: t`Service`,
    reason: t`Purpose of visit`,
  };
  const was = describe(before);
  const is = describe(now);
  return (Object.keys(labels) as (keyof typeof labels)[])
    .filter((key) => was[key].raw !== is[key].raw)
    .map((key) => ({
      key,
      label: labels[key],
      was: was[key].words,
      is: is[key].words,
      alsoMine: mine[key] !== undefined && mine[key] !== is[key].raw,
    }));
}

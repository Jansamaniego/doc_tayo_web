import { t } from '@lingui/core/macro';

import { formatTime, isSameDayInZone } from '@/lib/datetime/index.ts';

import type { Appointment } from './api/appointments.ts';

/** When an appointment is, in the branch's zone: as shown, and in words for a screen reader. */
export function appointmentTime({
  appointment: { kind, startsAt, endsAt },
  timeZone,
}: {
  appointment: Pick<Appointment, 'kind' | 'startsAt' | 'endsAt'>;
  timeZone: string;
}): {
  shown: string;
  /** For narrow places (the week): "9:00–9:30 AM" when both share AM or PM. */
  short: string;
  spoken: string;
} {
  const start = formatTime({ iso: startsAt, timeZone });
  // A walk-in's end is only an estimate (docs/appointments-integration.md).
  if (kind === 'walk_in') {
    const arrived = t`Arrived ${start}`;
    return { shown: arrived, short: arrived, spoken: arrived };
  }
  const end = formatTime({ iso: endsAt, timeZone });
  if (isSameDayInZone({ first: startsAt, second: endsAt, timeZone })) {
    const [startClock, startHalf] = start.split(' ');
    const [endClock, endHalf] = end.split(' ');
    const shown = `${start} – ${end}`;
    return {
      shown,
      short:
        startHalf === endHalf ? `${startClock ?? ''}–${endClock ?? ''} ${endHalf ?? ''}` : shown,
      spoken: t`${start} to ${end}`,
    };
  }
  const nextDay = t`${start} – ${end} (next day)`;
  return { shown: nextDay, short: nextDay, spoken: t`${start} to ${end} the next day` };
}

import { isSameDayInZone } from '@/lib/datetime/index.ts';

import type { Appointment } from './api/appointments.ts';

export type AppointmentAction = 'check_in' | 'no_show' | 'cancel' | 'edit';

/** Only a booked appointment that is still scheduled can be edited. */
export const isEditable = ({ status, kind }: Pick<Appointment, 'status' | 'kind'>): boolean =>
  status === 'scheduled' && kind === 'scheduled';

/**
 * What may be done with an appointment now, as the API would allow it (the status table of
 * docs/appointments-integration.md). A button it would refuse is not offered.
 */
export function appointmentActions({
  appointment: { status, kind, startsAt },
  now,
  timeZone,
}: {
  appointment: Pick<Appointment, 'status' | 'kind' | 'startsAt'>;
  now: Date;
  /** The branch's zone: it decides which day the appointment is on. */
  timeZone: string;
}): AppointmentAction[] {
  if (status === 'checked_in') return ['cancel'];
  if (status !== 'scheduled') return [];
  const actions: AppointmentAction[] = [];
  if (isSameDayInZone({ first: startsAt, second: now.toISOString(), timeZone })) {
    actions.push('check_in');
  }
  if (now.getTime() >= Date.parse(startsAt)) actions.push('no_show');
  actions.push('cancel');
  if (isEditable({ status, kind })) actions.push('edit');
  return actions;
}

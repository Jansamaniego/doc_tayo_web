import { describe, expect, it } from 'vitest';

import type { Appointment } from './api/appointments.ts';
import { appointmentActions, type AppointmentAction } from './appointment-actions.ts';

const MANILA = 'Asia/Manila';
/** 9:00 AM on 7 December in Manila: 8:00 PM on 6 December in New York (the runner). */
const START = '2026-12-07T01:00:00.000Z';

const actions = ({
  status = 'scheduled',
  kind = 'scheduled',
  startsAt = START,
  now,
}: {
  status?: Appointment['status'];
  kind?: Appointment['kind'];
  startsAt?: string;
  now: string;
}) =>
  appointmentActions({
    appointment: { status, kind, startsAt },
    now: new Date(now),
    timeZone: MANILA,
  });

describe('appointmentActions (the guide’s status table)', () => {
  const afterStart = '2026-12-07T02:00:00.000Z';

  it.each<[Appointment['status'], Appointment['kind'], AppointmentAction[]]>([
    ['scheduled', 'scheduled', ['check_in', 'no_show', 'cancel', 'edit']],
    // A walk-in is never `scheduled`; if one were, it could still not be edited.
    ['scheduled', 'walk_in', ['check_in', 'no_show', 'cancel']],
    ['checked_in', 'scheduled', ['cancel']],
    ['checked_in', 'walk_in', ['cancel']],
    ['completed', 'scheduled', []],
    ['completed', 'walk_in', []],
    ['cancelled', 'scheduled', []],
    ['cancelled', 'walk_in', []],
    ['no_show', 'scheduled', []],
    ['no_show', 'walk_in', []],
  ])('offers for a %s %s appointment: %j', (status, kind, expected) => {
    expect(actions({ status, kind, now: afterStart })).toEqual(expected);
  });

  it.each([
    ['the evening before in the branch', '2026-12-06T15:59:00.000Z', false],
    ['just after the branch’s midnight', '2026-12-06T16:00:00.000Z', true],
    ['just before the next midnight', '2026-12-07T15:59:00.000Z', true],
    ['the next day', '2026-12-07T16:00:00.000Z', false],
  ])('offers Check in on the appointment’s own day only: %s', (_when, now, offered) => {
    expect(actions({ now }).includes('check_in')).toBe(offered);
  });

  it('uses the branch’s day for a late appointment seen from another zone', () => {
    // 11:30 PM in Manila on 7 December is 10:30 AM in New York that day.
    const startsAt = '2026-12-07T15:30:00.000Z';
    expect(actions({ startsAt, now: '2026-12-07T15:59:00.000Z' })).toContain('check_in');
    expect(actions({ startsAt, now: '2026-12-07T16:01:00.000Z' })).not.toContain('check_in');
  });

  it.each([
    ['one minute before the start', '2026-12-07T00:59:00.000Z', false],
    ['at the start', START, true],
    ['the day after', '2026-12-08T01:00:00.000Z', true],
  ])('offers No-show once the start has passed: %s', (_when, now, offered) => {
    expect(actions({ now }).includes('no_show')).toBe(offered);
  });

  it('offers Cancel and Edit on any day', () => {
    expect(actions({ now: '2026-12-01T00:00:00.000Z' })).toEqual(['cancel', 'edit']);
  });
});

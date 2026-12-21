import { useLingui } from '@lingui/react/macro';

import { ActionMenu } from '@/design-system/components/action-menu.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { useSession } from '@/api/session/session-store.ts';
import { AppButtonLink, useGoTo } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

import type { Appointment } from '../api/appointments.ts';
import { appointmentActions } from '../appointment-actions.ts';
import type { StatusAction, StatusActions } from './use-status-actions.tsx';

type Words = Record<StatusAction, { label: string; working: string; suffix: string }>;

/** What may be done to one appointment now, and the words for it. */
function useOffered({
  appointment,
  timeZone,
  actions,
  startOffered,
}: {
  appointment: Appointment;
  timeZone: string;
  actions: StatusActions;
  startOffered: boolean;
}) {
  const { t } = useLingui();
  const session = useSession();
  const name = patientFullName(appointment.patient);
  const words: Words = {
    check_in: { label: t`Check in`, working: t`Checking in…`, suffix: name },
    no_show: { label: t`No-show`, working: t`Saving…`, suffix: t`for ${name}` },
    cancel: { label: t`Cancel appointment`, working: t`Cancelling…`, suffix: t`for ${name}` },
  };
  // A checked-in patient is seen next: whoever does intake may start the consultation.
  const mayStart =
    startOffered &&
    appointment.status === 'checked_in' &&
    session.status === 'signed-in' &&
    can(session.permissions, 'encounters.intake');
  const offered = actions.may
    ? appointmentActions({ appointment, now: actions.now, timeZone })
    : [];
  return { name, words, mayStart, offered, running: actions.running[appointment.id] };
}

/**
 * A row of the day list: its next step as a button (Start consultation, or Check in) and the rest
 * under "More" (plans/17-ui-revamp.md §4). Checking in is the front desk's most frequent action, so it
 * stays one press.
 */
export function AppointmentRowActions({
  appointment,
  timeZone,
  actions,
}: {
  appointment: Appointment;
  timeZone: string;
  actions: StatusActions;
}) {
  const { t } = useLingui();
  const goTo = useGoTo();
  const { name, words, mayStart, offered, running } = useOffered({
    appointment,
    timeZone,
    actions,
    startOffered: true,
  });
  const checkIn = !mayStart && offered.includes('check_in');
  const order = ['edit', 'check_in', 'no_show', 'cancel'] as const;
  const rest = order.filter(
    (action) => offered.includes(action) && !(checkIn && action === 'check_in'),
  );
  if (!mayStart && offered.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {mayStart && (
        <AppButtonLink
          href={`/consultations/new?appointment=${appointment.id}`}
          variant="secondary"
        >
          {t`Start consultation`} <span className="sr-only">{t`for ${name}`}</span>
        </AppButtonLink>
      )}
      {checkIn && (
        <Button
          variant="secondary"
          loading={running === 'check_in'}
          onClick={() => {
            actions.press('check_in', appointment);
          }}
        >
          {running === 'check_in' ? words.check_in.working : words.check_in.label}{' '}
          <span className="sr-only">{name}</span>
        </Button>
      )}
      <ActionMenu
        label={
          <>
            {t`More`} <span className="sr-only">{t`actions for ${name}`}</span>
          </>
        }
        loading={running !== undefined && running !== 'check_in'}
        items={rest.map((action) =>
          action === 'edit'
            ? {
                key: action,
                label: t`Edit`,
                onSelect: () => {
                  goTo(`/appointments/${appointment.id}/edit`);
                },
              }
            : {
                key: action,
                label: words[action].label,
                tone: action === 'cancel' ? ('danger' as const) : undefined,
                onSelect: () => {
                  actions.press(action, appointment);
                },
              },
        )}
      />
    </div>
  );
}

/** The buttons of one appointment, each named with the patient it acts on. */
export function AppointmentButtons({
  appointment,
  timeZone,
  actions,
  primaryEdit = false,
  startOffered = true,
}: {
  appointment: Appointment;
  /** The branch's zone. */
  timeZone: string;
  actions: StatusActions;
  /** On the appointment's own page, Edit is the screen's primary action. */
  primaryEdit?: boolean;
  /** False once the appointment page knows it has a consultation: it offers to open that one. */
  startOffered?: boolean;
}) {
  const { t } = useLingui();
  const { name, words, mayStart, offered, running } = useOffered({
    appointment,
    timeZone,
    actions,
    startOffered,
  });
  if (!mayStart && offered.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {mayStart && (
        <AppButtonLink
          href={`/consultations/new?appointment=${appointment.id}`}
          variant="secondary"
        >
          {t`Start consultation`} <span className="sr-only">{t`for ${name}`}</span>
        </AppButtonLink>
      )}
      {offered.map((action) => {
        if (action === 'edit') {
          return (
            <AppButtonLink
              key={action}
              href={`/appointments/${appointment.id}/edit`}
              variant={primaryEdit ? 'primary' : 'secondary'}
            >
              {t`Edit`} <span className="sr-only">{t`appointment of ${name}`}</span>
            </AppButtonLink>
          );
        }
        const { label, working, suffix } = words[action];
        return (
          <Button
            key={action}
            variant={action === 'cancel' ? 'danger-secondary' : 'secondary'}
            loading={running === action}
            onClick={() => {
              actions.press(action, appointment);
            }}
          >
            {running === action ? working : label}{' '}
            {/* Heard, not seen: which row the button acts on. */}
            <span className="sr-only">{suffix}</span>
          </Button>
        );
      })}
    </div>
  );
}

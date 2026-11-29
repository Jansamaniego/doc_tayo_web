import { useLingui } from '@lingui/react/macro';

import { Button } from '@/design-system/components/button.tsx';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { AppButtonLink } from '@/lib/app-link.tsx';

import type { Appointment } from '../api/appointments.ts';
import { appointmentActions } from '../appointment-actions.ts';
import type { StatusAction, StatusActions } from './use-status-actions.tsx';

/** The buttons of one appointment, each named with the patient it acts on. */
export function AppointmentButtons({
  appointment,
  timeZone,
  actions,
  primaryEdit = false,
}: {
  appointment: Appointment;
  /** The branch's zone. */
  timeZone: string;
  actions: StatusActions;
  /** On the appointment's own page, Edit is the screen's primary action. */
  primaryEdit?: boolean;
}) {
  const { t } = useLingui();
  const name = patientFullName(appointment.patient);
  const words: Record<StatusAction, { label: string; working: string; suffix: string }> = {
    check_in: { label: t`Check in`, working: t`Checking in…`, suffix: name },
    no_show: { label: t`No-show`, working: t`Saving…`, suffix: t`for ${name}` },
    cancel: { label: t`Cancel appointment`, working: t`Cancelling…`, suffix: t`for ${name}` },
  };
  const offered = appointmentActions({ appointment, now: actions.now, timeZone });
  if (!actions.may || offered.length === 0) return null;
  const running = actions.running[appointment.id];

  return (
    <div className="flex flex-wrap gap-3">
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

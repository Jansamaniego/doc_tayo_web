import { useLingui } from '@lingui/react/macro';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

import { asApiError, type ApiError } from '@/api/errors.ts';
import { useActiveTenantId, useSession } from '@/api/session/session-store.ts';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { clinicOpenNow, type OpenedClinic } from '@/lib/opened-clinic.tsx';
import { can } from '@/lib/permissions.ts';
import { useNow } from '@/lib/use-now.ts';

import {
  useCancelAppointment,
  useCheckIn,
  useMarkNoShow,
  type Appointment,
} from '../api/appointments.ts';
import type { AppointmentAction } from '../appointment-actions.ts';
import { ActionProblem, isStale } from './ActionProblem.tsx';
import { CancelDialog } from './CancelDialog.tsx';

export type StatusAction = Exclude<AppointmentAction, 'edit'>;

/** The appointment as it was when a button was pressed, and the clinic it was shown in. */
interface Target {
  appointment: Appointment;
  clinic: OpenedClinic;
}

export interface StatusActions {
  /** Whether this person may change appointments at all. */
  may: boolean;
  now: Date;
  /** The action being sent for each appointment id. */
  running: Partial<Record<string, StatusAction>>;
  press: (action: StatusAction, appointment: Appointment) => void;
  /** The dialogs and what went wrong: render it once, outside the list the rows live in. */
  feedback: ReactNode;
}

/**
 * Check in, cancel and no-show (P9-19 to P9-21). Held above the rows, so a question or a refusal stays
 * on screen when the row it came from leaves the list.
 */
export function useStatusActions({
  focusTarget,
}: {
  /** Gets the focus when the button that was pressed is no longer there. */
  focusTarget: RefObject<HTMLElement | null>;
}): StatusActions {
  const { t } = useLingui();
  const session = useSession();
  const activeTenantId = useActiveTenantId();
  const checkIn = useCheckIn();
  const cancel = useCancelAppointment();
  const noShow = useMarkNoShow();
  const now = useNow();
  const [asking, setAsking] = useState<Target & { action: 'cancel' | 'no_show' }>();
  const [problem, setProblem] = useState<Target & { error: ApiError }>();
  const [running, setRunning] = useState<StatusActions['running']>({});
  const inFlight = useRef(new Set<string>());
  /** Counts the moments after which the pressed button may be gone. */
  const [settled, setSettled] = useState(0);

  useEffect(() => {
    if (settled === 0) return;
    // After a closing dialog has tried to hand the focus back (it does so on a timer).
    const timer = window.setTimeout(() => {
      if (document.activeElement === document.body) focusTarget.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [settled, focusTarget]);

  /** Sends one action. A refusal the cancel dialog can show itself is thrown on. */
  async function run({
    action,
    appointment,
    clinic,
    reason = '',
  }: Target & { action: StatusAction; reason?: string }): Promise<void> {
    const { id: appointmentId, version } = appointment;
    if (inFlight.current.has(appointmentId)) return;
    inFlight.current.add(appointmentId);
    setRunning((current) => ({ ...current, [appointmentId]: action }));
    setProblem(undefined);
    const name = patientFullName(appointment.patient);
    const change = { appointmentId, version, tenantId: clinic.tenantId };
    try {
      if (action === 'check_in') {
        await checkIn.mutateAsync(change);
        notify.success(t`${name} is checked in.`);
      } else if (action === 'no_show') {
        await noShow.mutateAsync(change);
        notify.success(t`${name} is marked as a no-show.`);
      } else {
        await cancel.mutateAsync({ ...change, reason });
        notify.success(t`The appointment for ${name} is cancelled.`);
      }
    } catch (thrown) {
      const error = asApiError(thrown);
      if (action === 'cancel' && !isStale(error) && error.code !== 'NOT_FOUND') throw error;
      setProblem({ appointment, clinic, error });
    } finally {
      inFlight.current.delete(appointmentId);
      setRunning((current) => ({ ...current, [appointmentId]: undefined }));
      setSettled((count) => count + 1);
    }
  }

  function press(action: StatusAction, appointment: Appointment): void {
    if (inFlight.current.has(appointment.id)) return;
    const target = { appointment, clinic: clinicOpenNow() };
    if (action === 'check_in') void run({ ...target, action });
    else {
      setProblem(undefined);
      setAsking({ ...target, action });
    }
  }

  const close = (): void => {
    setAsking(undefined);
    setSettled((count) => count + 1);
  };
  const askedName = asking ? patientFullName(asking.appointment.patient) : '';
  // What happened in another clinic is not this screen's news, except that nothing was saved there.
  const shown =
    problem &&
    (problem.clinic.tenantId === activeTenantId || problem.error.code === 'TENANT_MISMATCH')
      ? problem
      : undefined;

  const feedback = (
    <>
      {shown && (
        <ActionProblem
          error={shown.error}
          appointmentId={shown.appointment.id}
          patientName={patientFullName(shown.appointment.patient)}
          clinic={shown.clinic}
          onDismiss={() => {
            setProblem(undefined);
          }}
        />
      )}
      {asking?.action === 'cancel' && (
        <CancelDialog
          patientName={askedName}
          clinic={asking.clinic}
          onSend={(reason) => run({ ...asking, reason })}
          onClose={close}
        />
      )}
      {asking?.action === 'no_show' && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) close();
          }}
          title={t`Mark ${askedName} as a no-show?`}
          description={t`This cannot be undone. The time becomes free again.`}
          confirmLabel={t`Mark as no-show`}
          cancelLabel={t`Go back`}
          onConfirm={() => {
            void run(asking);
          }}
        />
      )}
    </>
  );

  return {
    may: session.status === 'signed-in' && can(session.permissions, 'appointments.manage'),
    now,
    running,
    press,
    feedback,
  };
}

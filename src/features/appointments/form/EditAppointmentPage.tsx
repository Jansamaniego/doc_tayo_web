import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { branchTimeZone, useBranch } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { useKeptForClinic, useOpenedClinic, type OpenedClinic } from '@/lib/opened-clinic.tsx';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { useFreshAppointment, type Appointment } from '../api/appointments.ts';
import {
  AppointmentNotFound,
  BackToAppointments,
  isAppointmentNotFound,
} from '../record/AppointmentNotFound.tsx';
import { isEditable } from '../appointment-actions.ts';
import { EditForm } from './EditForm.tsx';

interface FormProps {
  clinic: OpenedClinic;
  onSaved: () => void;
  onGone: () => void;
}

/** Waits for the branch and the clinic's zone: no time is shown until the zone is known. */
function InBranch({ opened, ...props }: FormProps & { opened: Appointment }) {
  const { t } = useLingui();
  const { tenantId } = props.clinic;
  const branchRead = useBranch(opened.branchId);
  const profile = useClinicProfile();
  const branch = useKeptForClinic({ data: branchRead.data, tenantId });
  const clinicZone = useKeptForClinic({ data: profile.data?.timezone, tenantId });

  if (branch && clinicZone !== undefined) {
    return (
      <EditForm
        {...props}
        opened={opened}
        branch={branch}
        clinicZone={clinicZone}
        timeZone={branchTimeZone({ branch, clinicZone })}
      />
    );
  }
  const failed = branchRead.isError ? branchRead : profile.isError ? profile : undefined;
  if (!failed) return <LoadingState label={t`Loading the form…`} />;
  const error = asApiError(failed.error);
  return (
    <ErrorState
      message={messageForError(error)}
      requestId={error.requestId}
      onRetry={() => {
        void failed.refetch();
      }}
    />
  );
}

/** Reads the appointment afresh, and keeps that first reading for the form. */
function Opening({ appointmentId, ...props }: FormProps & { appointmentId: string }) {
  const { t } = useLingui();
  const appointment = useFreshAppointment(appointmentId);
  // Kept from the first read: a clinic switched in another tab empties the cache and this appointment
  // is "not found" there, but the form and what was entered must stay.
  const [opened, setOpened] = useState<Appointment>();
  if (opened === undefined && appointment.data && appointment.isFetchedAfterMount) {
    setOpened(appointment.data);
  }

  if (opened) {
    if (isEditable(opened)) return <InBranch {...props} opened={opened} />;
    return (
      <div className="flex flex-col gap-3">
        <p className="font-semibold">{t`This appointment cannot be changed.`}</p>
        <p>{t`Only a booked appointment that is still scheduled can be changed.`}</p>
        <AppLink href={`/appointments/${opened.id}`} standalone>
          {t`Open the appointment`}
        </AppLink>
      </div>
    );
  }
  if (appointment.isError) {
    const error = asApiError(appointment.error);
    if (isAppointmentNotFound(error)) return <AppointmentNotFound />;
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void appointment.refetch();
        }}
      />
    );
  }
  return <LoadingState label={t`Loading the appointment…`} />;
}

/** Move or edit a booked appointment (plans/09-appointments.md, 9.4). */
export function EditAppointmentPage({
  appointmentId,
  onSaved,
}: {
  appointmentId: string;
  onSaved: () => void;
}) {
  const { t } = useLingui();
  usePageTitle(t`Edit appointment`);
  const clinic = useOpenedClinic();
  const session = useSession();
  const [atOpening] = useState(() => (session.status === 'signed-in' ? session.permissions : []));
  const permissions =
    useKeptForClinic({
      data: session.status === 'signed-in' ? session.permissions : undefined,
      tenantId: clinic.tenantId,
    }) ?? atOpening;
  const [isGone, setIsGone] = useState(false);
  // The form picks a practitioner and a service: without seeing them there is no form.
  const missing = [
    {
      permission: 'directory.read',
      reason: t`You cannot see practitioners, so you cannot edit appointments.`,
    },
    {
      permission: 'services.read',
      reason: t`You cannot see services, so you cannot edit appointments.`,
    },
  ].filter(({ permission }) => !can(permissions, permission));

  if (isGone) return <AppointmentNotFound />;

  return (
    <PageLayout width="form">
      <PageHeader title={t`Edit appointment`} back={<BackToAppointments />} />
      {missing.length > 0 ? (
        missing.map(({ permission, reason }) => <p key={permission}>{reason}</p>)
      ) : (
        <Opening
          appointmentId={appointmentId}
          clinic={clinic}
          onSaved={onSaved}
          onGone={() => {
            setIsGone(true);
          }}
        />
      )}
    </PageLayout>
  );
}

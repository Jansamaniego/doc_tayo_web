import { useLingui } from '@lingui/react/macro';
import { useEffect, useRef, useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { createIdempotentAction } from '@/api/idempotency.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { useAppointment, type Appointment } from '@/features/appointments/api/appointments.ts';
import { appointmentTime } from '@/features/appointments/appointment-time.ts';
import { PractitionerPicker } from '@/features/appointments/form/PractitionerPicker.tsx';
import { isAppointmentNotFound } from '@/features/appointments/record/AppointmentNotFound.tsx';
import { branchTimeZone, useBranch, type Branch } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { useDirectory } from '@/features/practitioners/api/directory.ts';
import { AppButtonLink, AppLink } from '@/lib/app-link.tsx';
import { formatDate } from '@/lib/datetime/index.ts';
import {
  SaveFailure,
  useKeptForClinic,
  useOpenedClinic,
  type OpenedClinic,
} from '@/lib/opened-clinic.tsx';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { useEncounterList, useStartEncounter, type EncounterSummary } from '../api/encounters.ts';

/** The consultation an appointment already has; a voided one does not count. */
const current = (list: EncounterSummary[] | undefined) =>
  list?.find((encounter) => encounter.status !== 'voided');

type Refusal = 'not-checked-in' | 'archived' | 'gone';

function StartForm({
  appointment,
  branch,
  timeZone,
  clinic,
  onOpen,
  onRecheck,
}: {
  appointment: Appointment;
  branch: Branch;
  timeZone: string;
  clinic: OpenedClinic;
  onOpen: (encounterId: string) => void;
  /** Reads the appointment's consultations again; resolves to the one it has now. */
  onRecheck: () => Promise<EncounterSummary | undefined>;
}) {
  const { t } = useLingui();
  const { tenantId } = clinic;
  const start = useStartEncounter();
  const everyone = useDirectory({ practitionersOnly: true });
  const here = useDirectory({ practitionersOnly: true, branchId: branch.id });
  const practitioners = useKeptForClinic({ data: everyone.data, tenantId }) ?? [];
  const atBranch = useKeptForClinic({ data: here.data, tenantId }) ?? [];
  const [practitionerId, setPractitionerId] = useState(appointment.practitioner.membershipId);
  const [fieldError, setFieldError] = useState<string>();
  const [refusal, setRefusal] = useState<Refusal>();
  const [failure, setFailure] = useState<ApiError>();
  const [sending, setSending] = useState(false);
  /** One key per start: kept to retry it, replaced once the practitioner changes. */
  const action = useRef<{ sent: string; run: ReturnType<typeof createIdempotentAction> }>(null);

  async function refused(error: ApiError): Promise<void> {
    if (error.code === 'CONFLICT') {
      const existing = await onRecheck();
      if (existing) onOpen(existing.id);
      else setRefusal('not-checked-in');
    } else if (error.code === 'PATIENT_ARCHIVED') {
      setRefusal('archived');
    } else if (error.code === 'NOT_A_PRACTITIONER') {
      setPractitionerId('');
      setFieldError(t`This practitioner can no longer be chosen.`);
      void everyone.refetch();
      void here.refetch();
    } else if (error.details.some((detail) => detail.field === 'branchId')) {
      setFailure(undefined);
      setRefusal('gone');
    } else {
      setFailure(error);
    }
  }

  async function send(): Promise<void> {
    if (sending) return;
    setFieldError(undefined);
    setRefusal(undefined);
    setFailure(undefined);
    if (practitionerId === '') {
      setFieldError(t`Choose the practitioner.`);
      return;
    }
    const body = {
      patientId: appointment.patient.id,
      branchId: appointment.branchId,
      practitionerMembershipId: practitionerId,
      appointmentId: appointment.id,
    };
    if (action.current?.sent !== practitionerId) {
      action.current = { sent: practitionerId, run: createIdempotentAction() };
    }
    setSending(true);
    try {
      const encounter = await action.current.run((idempotencyKey) =>
        start.mutateAsync({ body, tenantId, idempotencyKey }),
      );
      onOpen(encounter.id);
    } catch (error) {
      await refused(asApiError(error));
    } finally {
      setSending(false);
    }
  }

  const day = formatDate({ iso: appointment.startsAt, timeZone, style: 'weekday' });
  const { shown } = appointmentTime({ appointment, timeZone });
  const page = `/appointments/${appointment.id}`;

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <div className="flex flex-col gap-1">
        <p className="break-words text-body-lg font-semibold">
          {`${patientFullName(appointment.patient)} · ${appointment.patient.patientNumber}`}
        </p>
        <p>{`${branch.name} · ${day} · ${shown}`}</p>
      </div>
      <PractitionerPicker
        everyone={practitioners}
        atBranch={new Set(atBranch.map((entry) => entry.membershipId))}
        branchName={branch.name}
        value={practitionerId}
        onChange={(next) => {
          setPractitionerId(next);
          setFieldError(undefined);
        }}
        error={fieldError}
        booked={{
          value: appointment.practitioner.membershipId,
          label: appointment.practitioner.displayName,
        }}
      />
      {refusal === 'not-checked-in' && (
        <Alert variant="warning">
          <p>{t`This appointment is no longer checked in.`}</p>
          <AppLink href={page} standalone>
            {t`Open the appointment`}
          </AppLink>
        </Alert>
      )}
      {refusal === 'archived' && (
        <Alert variant="danger">
          <p>{t`This patient record is archived.`}</p>
          <AppLink href={`/patients/${appointment.patient.id}`} standalone>
            {t`Open the patient record`}
          </AppLink>
        </Alert>
      )}
      {refusal === 'gone' && <Alert variant="danger">{t`This branch is closed.`}</Alert>}
      {failure && <SaveFailure error={failure} openedIn={clinic} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" loading={sending} loadingText={t`Starting…`}>
          {t`Start consultation`}
        </Button>
        <AppButtonLink href={page} variant="secondary">
          {t`Cancel`}
        </AppButtonLink>
      </div>
    </form>
  );
}

/** Reads what the form needs, kept for the clinic the page was opened in. */
function ForAppointment({
  appointmentId,
  onOpen,
}: {
  appointmentId: string;
  onOpen: (encounterId: string) => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const { tenantId } = clinic;
  const appointmentRead = useAppointment(appointmentId);
  const listRead = useEncounterList({ appointmentId });
  const appointment = useKeptForClinic({ data: appointmentRead.data, tenantId });
  const list = useKeptForClinic({ data: listRead.data?.data, tenantId });
  const branchRead = useBranch(appointment?.branchId ?? '');
  const profile = useClinicProfile();
  const branch = useKeptForClinic({ data: branchRead.data, tenantId });
  const clinicZone = useKeptForClinic({ data: profile.data?.timezone, tenantId });
  const existing = current(list);
  const opened = useRef(false);

  useEffect(() => {
    if (existing && !opened.current) {
      opened.current = true;
      onOpen(existing.id);
    }
  }, [existing, onOpen]);

  if (appointmentRead.isError && isAppointmentNotFound(asApiError(appointmentRead.error))) {
    return <p>{t`We could not find this appointment`}</p>;
  }
  const failed = [appointmentRead, listRead, branchRead, profile].find(
    (query) => query.isError && !query.data,
  );
  if (failed) {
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
  if (!appointment || !list || existing || !branch || clinicZone === undefined) {
    return <LoadingState label={t`Loading…`} />;
  }
  if (appointment.status !== 'checked_in') {
    return (
      <div className="flex flex-col gap-3">
        <p>{t`Only a checked-in appointment can start a consultation.`}</p>
        <AppLink href={`/appointments/${appointment.id}`} standalone>
          {t`Open the appointment`}
        </AppLink>
      </div>
    );
  }
  return (
    <StartForm
      appointment={appointment}
      branch={branch}
      timeZone={branchTimeZone({ branch, clinicZone })}
      clinic={clinic}
      onOpen={onOpen}
      onRecheck={async () => current((await listRead.refetch()).data?.data)}
    />
  );
}

/**
 * Starts a consultation for a checked-in appointment, or opens the one it already has
 * (plans/10-consultations.md, P10-5).
 */
export function StartConsultationPage({
  appointmentId,
  onOpen,
}: {
  /** From the address; undefined when it is missing or not an id. */
  appointmentId: string | undefined;
  /** Opens a consultation (replacing this page in the history). */
  onOpen: (encounterId: string) => void;
}) {
  const { t } = useLingui();
  usePageTitle(t`Start a consultation`);
  const session = useSession();
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  // The page reads the appointment and offers practitioners: without seeing them there is no form.
  const missing = [
    {
      permission: 'appointments.read',
      reason: t`You cannot see appointments, so you cannot start a consultation here.`,
    },
    {
      permission: 'directory.read',
      reason: t`You cannot see practitioners, so you cannot start a consultation here.`,
    },
  ].filter(({ permission }) => !can(permissions, permission));

  function content() {
    if (missing.length > 0) {
      return missing.map(({ permission, reason }) => <p key={permission}>{reason}</p>);
    }
    if (!appointmentId) {
      return (
        <div className="flex flex-col gap-3">
          <p>{t`Start a consultation from a checked-in appointment.`}</p>
          <AppLink href="/appointments" standalone>
            {t`Appointments`}
          </AppLink>
        </div>
      );
    }
    return <ForAppointment appointmentId={appointmentId} onOpen={onOpen} />;
  }

  return (
    <PageLayout width="reading">
      <PageHeader title={t`Start a consultation`} />
      {content()}
    </PageLayout>
  );
}

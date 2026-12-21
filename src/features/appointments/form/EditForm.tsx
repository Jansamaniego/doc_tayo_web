import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { messageForFieldError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { sessionStore } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import {
  FormErrorSummary,
  type SummaryEntry,
} from '@/design-system/patterns/form-error-summary.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import type { Branch } from '@/features/clinic/api/branches.ts';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { AppButtonLink, AppLink } from '@/lib/app-link.tsx';
import { ChangedMeanwhile, type OtherChange } from '@/lib/changed-meanwhile.tsx';
import { todayInZone } from '@/lib/datetime/index.ts';
import { addDays } from '@/lib/datetime/plain-date.ts';
import { LeaveGuard } from '@/lib/leave-guard.tsx';
import { SaveFailure, type OpenedClinic } from '@/lib/opened-clinic.tsx';

import {
  fetchAppointment,
  useRescheduleAppointment,
  type Appointment,
} from '../api/appointments.ts';
import {
  editMinutes,
  editProblems,
  editValues,
  MAX_DAYS_AHEAD,
  toChanges,
  type BookingField,
} from './appointment-form-values.ts';
import {
  AppointmentFields,
  useAppointmentLabels,
  type AppointmentFieldValues,
} from './AppointmentFields.tsx';
import { isEditable } from '../appointment-actions.ts';
import { theirChanges } from './their-changes.ts';
import { useAppointmentChoices } from './use-appointment-choices.ts';

/**
 * Moves or edits a booked appointment: only what changed, with the version the form is based on. If
 * someone else saved first, the appointment is read again, their changes are listed, what was entered
 * stays, and nothing is saved until Save is pressed again (P9-21).
 */
export function EditForm({
  opened,
  branch,
  timeZone,
  clinicZone,
  clinic,
  onSaved,
  onGone,
}: {
  opened: Appointment;
  branch: Branch;
  timeZone: string;
  clinicZone: string;
  clinic: OpenedClinic;
  onSaved: () => void;
  /** The appointment no longer exists. */
  onGone: () => void;
}) {
  const { t } = useLingui();
  const labels = useAppointmentLabels();
  const { tenantId } = clinic;
  const reschedule = useRescheduleAppointment();
  /** The appointment the form is based on: its values and version are what "changed" is measured by. */
  const [base, setBase] = useState(opened);
  /** Only what the person entered: everything else follows the appointment, also a newer one. */
  const [draft, setDraft] = useState<Partial<AppointmentFieldValues>>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [summary, setSummary] = useState<SummaryEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ApiError>();
  const [theirs, setTheirs] = useState<OtherChange[]>();
  /** Set once the appointment can no longer be edited. */
  const [movedOn, setMovedOn] = useState<Appointment>();
  const [nothingToChange, setNothingToChange] = useState(false);
  const [sending, setSending] = useState(false);
  const saved = useRef(false);

  const choices = useAppointmentChoices({ tenantId, branchId: branch.id });
  const values = { ...editValues({ appointment: base, timeZone }), ...draft };
  const service = choices.services?.find((item) => item.id === values.serviceId);
  const minutes = editMinutes({
    appointment: base,
    serviceId: values.serviceId,
    usual: service?.defaultDurationMinutes,
  });
  const edited = { appointment: base, values, minutes, timeZone };
  const today = todayInZone({ timeZone });
  const bookedDate = editValues({ appointment: base, timeZone }).date;

  const update = (changes: Partial<AppointmentFieldValues>): void => {
    setNothingToChange(false);
    setDraft((current) => ({ ...current, ...changes }));
  };
  /** Back to what the appointment has. */
  const forget = (field: keyof AppointmentFieldValues): void => {
    setDraft((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)),
    );
  };

  function show(problems: SummaryEntry[]): void {
    setErrors(Object.fromEntries(problems.map(({ name, message }) => [name, message])));
    setSummary(problems);
    setAttempt((count) => count + 1);
  }

  function showApiProblems(error: ApiError): void {
    show(
      error.details.map((detail) => {
        let message = messageForFieldError(detail);
        if (detail.field === 'serviceId') {
          message = t`This service is no longer offered.`;
          forget('serviceId');
          choices.refetchServices();
        }
        return {
          name: detail.field,
          label: Object.hasOwn(labels, detail.field)
            ? labels[detail.field as BookingField]
            : t`Something else`,
          message,
        };
      }),
    );
  }

  /** A refusal that means the form is out of date, or something is gone: read it and see which. */
  async function readAgain(error: ApiError): Promise<void> {
    let latest: Appointment;
    try {
      latest = await fetchAppointment({ appointmentId: base.id, tenantId });
    } catch (thrown) {
      const readError = asApiError(thrown);
      if (readError.code === 'NOT_FOUND') onGone();
      else setFailure(readError);
      return;
    }
    if (error.code === 'NOT_FOUND') {
      // The appointment is there, so it is one of the choices.
      choices.refetchPractitioners();
      choices.refetchServices();
      setFailure(error);
    } else if (!isEditable(latest)) {
      setMovedOn(latest);
    } else {
      setTheirs(theirChanges({ before: base, now: latest, mine: draft, timeZone }));
      setBase(latest);
    }
  }

  async function refused(error: ApiError): Promise<void> {
    if (error.code === 'VALIDATION_FAILED' && error.details.length > 0) {
      showApiProblems(error);
    } else if (error.code === 'NOT_A_PRACTITIONER') {
      const message = t`This practitioner can no longer be booked.`;
      update({ practitionerId: '' });
      show([{ name: 'practitionerMembershipId', label: labels.practitionerMembershipId, message }]);
      choices.refetchPractitioners();
    } else if (['VERSION_CONFLICT', 'CONFLICT', 'NOT_FOUND'].includes(error.code)) {
      await readAgain(error);
    } else {
      setFailure(error);
    }
  }

  async function send(): Promise<void> {
    if (sending || movedOn) return;
    setFailure(undefined);
    setNothingToChange(false);
    setErrors({});
    setSummary([]);
    const problems = editProblems({ ...edited, now: new Date() });
    if (problems.length > 0) {
      show(problems.map(({ field, message }) => ({ name: field, label: labels[field], message })));
      return;
    }
    const changes = toChanges(edited);
    if (Object.keys(changes).length === 0) {
      setNothingToChange(true);
      return;
    }
    setSending(true);
    setTheirs(undefined);
    try {
      await reschedule.mutateAsync({
        appointmentId: base.id,
        tenantId,
        version: base.version,
        changes,
      });
      saved.current = true;
      notify.success(t`Appointment changed.`);
      onSaved();
    } catch (error) {
      await refused(asApiError(error));
    } finally {
      setSending(false);
    }
  }

  const page = `/appointments/${base.id}`;
  const summaryLine = [patientFullName(base.patient), base.patient.patientNumber, branch.name].join(
    ' · ',
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <p className="break-words text-body-lg font-semibold">{summaryLine}</p>
      <p>{t`To change the branch or the patient, cancel this appointment and book again.`}</p>
      {theirs && (
        <ChangedMeanwhile
          title={t`Someone else changed this appointment while you were editing`}
          unchanged={t`None of the fields below changed, but the appointment did. Check it, then press Save again.`}
          changes={theirs}
        />
      )}
      <FormErrorSummary errors={summary} focusKey={attempt} />
      <AppointmentFields
        choices={choices}
        branch={branch}
        timeZone={timeZone}
        clinicZone={clinicZone}
        values={values}
        minutes={minutes}
        errors={errors}
        // An appointment of a past day keeps that day open, to correct its purpose.
        dateLimits={{
          min: bookedDate < today ? bookedDate : today,
          max: addDays({ date: today, days: MAX_DAYS_AHEAD }),
        }}
        onChange={update}
        booked={{
          practitioner: {
            value: base.practitioner.membershipId,
            label: base.practitioner.displayName,
            profileId: base.practitioner.profileId,
          },
          service: base.service ? { value: base.service.id, label: base.service.name } : undefined,
        }}
        hoursNote={<p>{t`This appointment’s own time counts as booked.`}</p>}
      />
      {failure?.code === 'PATIENT_ARCHIVED' ? (
        <Alert variant="danger">
          <p>{t`This patient record is archived.`}</p>
          <AppLink href={`/patients/${base.patient.id}`} standalone>
            {t`Open the patient record`}
          </AppLink>
        </Alert>
      ) : failure?.code === 'NOT_FOUND' ? (
        <Alert variant="danger">{t`Something you chose is no longer available.`}</Alert>
      ) : (
        failure && <SaveFailure error={failure} openedIn={clinic} />
      )}
      {nothingToChange && <p role="status">{t`Nothing to change.`}</p>}
      {movedOn ? (
        <Alert variant="warning">
          <p>{t`This appointment was changed by someone else. Here is what it shows now.`}</p>
          <p className="my-2">
            <RecordStatus kind="appointment" status={movedOn.status} />
          </p>
          <p>{t`It can no longer be edited.`}</p>
          <AppLink href={page} standalone>
            {t`Open the appointment`}
          </AppLink>
        </Alert>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" loading={sending} loadingText={t`Saving…`}>
            {t`Save changes`}
          </Button>
          <AppButtonLink href={page} variant="secondary">
            {t`Cancel`}
          </AppButtonLink>
        </div>
      )}
      <LeaveGuard
        shouldBlock={() =>
          Object.keys(draft).length > 0 &&
          !saved.current &&
          !movedOn &&
          // A session that ended must always reach the sign-in page.
          sessionStore.get().status === 'signed-in'
        }
      />
    </form>
  );
}

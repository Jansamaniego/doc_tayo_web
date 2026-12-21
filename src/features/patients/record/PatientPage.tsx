import { useLingui } from '@lingui/react/macro';
import { Copy } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { useMediaQuery } from '@/design-system/components/use-media-query.ts';
import { DetailRow } from '@/design-system/patterns/detail-row.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { AccessHistory } from '@/features/audit/AccessHistory.tsx';
import { PatientVisits } from '@/features/appointments/PatientVisits.tsx';
import { ClinicalSummary } from '@/features/clinical-summary/ClinicalSummary.tsx';
import { PatientConsultations } from '@/features/consultations/lists/PatientConsultations.tsx';
import { useClinicTimeZone } from '@/features/staff/api/clinic-time-zone.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { ageOn } from '@/lib/datetime/plain-date.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { usePatient, type Patient } from '../api/patients.ts';
import { birthDateWithAge } from '../birth-date.ts';
import { patientFullName } from '../patient-name.ts';
import { displayPhone } from '../phone-display.ts';
import { ArchivedBanner } from './ArchivedBanner.tsx';
import { usePatientActions } from './use-patient-actions.tsx';
import { BackToPatients, isPatientNotFound, PatientNotFound } from './PatientNotFound.tsx';

const ADULT_AGE = 18;

function isMinor({ birthDate, today }: { birthDate: string; today: string }): boolean {
  const { unit, value } = ageOn({ birthDate, today });
  return unit === 'months' || value < ADULT_AGE;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-card md:p-card-wide"
    >
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The number is read out to the patient and printed on slips: large, and one press to copy. */
function PatientNumber({ number }: { number: string }) {
  const { t } = useLingui();
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      // No clipboard here (an old browser, or not https): the number stays on screen to copy by hand.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="num text-h3 font-bold">{number}</span>
      <Button
        variant="secondary"
        icon={<Copy aria-hidden="true" className="size-5" />}
        onClick={() => void copy()}
      >
        {t`Copy number`}
      </Button>
      <span role="status">{copied && t`Copied`}</span>
    </div>
  );
}

function PatientRecord({ patient }: { patient: Patient }) {
  const { t } = useLingui();
  const timeZone = useClinicTimeZone();
  const today = timeZone ? todayInZone({ timeZone }) : undefined;
  const notRecorded = t`Not recorded`;
  const sexLabel: Record<Patient['sex'], string> = {
    female: t`Female`,
    male: t`Male`,
    unknown: notRecorded,
  };
  const { birthDate, guardianName, guardianPhone } = patient;
  const session = useSession();
  const mayManage = session.status === 'signed-in' && can(session.permissions, 'patients.manage');
  const mayBook = session.status === 'signed-in' && can(session.permissions, 'appointments.manage');
  // Allergies are clinical data since backend 5.4a: only clinical roles see them.
  const clinical = session.status === 'signed-in' && can(session.permissions, 'encounters.read');
  // On a wide screen the whole summary is open; on a phone only the allergies (Q46).
  const wide = useMediaQuery('(min-width: 48em)');
  const hasGuardian = guardianName !== null || guardianPhone !== null;
  const minor = birthDate !== null && today !== undefined && isMinor({ birthDate, today });
  const phone = (value: string | null) => (value ? displayPhone(value) : notRecorded);

  const actions = usePatientActions({ patient, mayManage, mayBook });

  return (
    <PageLayout width="content">
      <section aria-label={t`Patient summary`}>
        <PageHeader
          back={<BackToPatients />}
          title={patientFullName(patient)}
          details={
            <>
              <PatientNumber number={patient.patientNumber} />
              <span className="whitespace-nowrap">
                {birthDate === null ? notRecorded : birthDateWithAge({ birthDate, today })}
              </span>
              <span>{sexLabel[patient.sex]}</span>
            </>
          }
          primaryAction={actions.primary}
          moreActions={actions.more}
        />
      </section>
      <ArchivedBanner patient={patient} />
      {actions.panel}

      {/* The clinical summary comes first, allergies at its top: clinicians check them before
          anything else. It is read when the page opens (Q43); that read is logged. */}
      {clinical ? (
        <ClinicalSummary
          patientId={patient.id}
          patientName={patientFullName(patient)}
          timeZone={timeZone}
          startOpen={wide}
          readOnly={patient.archivedAt !== null}
        />
      ) : (
        <p className="text-ink-secondary">
          {t`Allergies and other clinical information are visible to doctors and nurses.`}
        </p>
      )}

      <div data-record-columns className="grid items-start gap-section lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-section">
          <Section title={t`Contact`}>
            <dl className="flex flex-col gap-3">
              <DetailRow label={t`Phone`}>{phone(patient.phone)}</DetailRow>
              <DetailRow label={t`Email`}>{patient.email ?? notRecorded}</DetailRow>
              <DetailRow label={t`Address`}>{patient.addressLine ?? notRecorded}</DetailRow>
              <DetailRow label={t`City`}>{patient.city ?? notRecorded}</DetailRow>
              <DetailRow label={t`Province`}>{patient.province ?? notRecorded}</DetailRow>
              {patient.appointmentRemindersOptOut && (
                <DetailRow
                  label={t`Appointment reminders`}
                >{t`Not sent to this patient`}</DetailRow>
              )}
            </dl>
          </Section>

          {(hasGuardian || minor) && (
            <Section title={t`Guardian`}>
              {hasGuardian ? (
                <dl className="flex flex-col gap-3">
                  <DetailRow label={t`Name`}>{guardianName ?? notRecorded}</DetailRow>
                  <DetailRow label={t`Phone`}>{phone(guardianPhone)}</DetailRow>
                </dl>
              ) : (
                <p>{t`No guardian recorded`}</p>
              )}
            </Section>
          )}

          <Section title={t`Front desk notes (not medical)`}>
            <p className="whitespace-pre-wrap break-words">{patient.notes ?? t`None recorded`}</p>
          </Section>
        </div>
        <div className="flex min-w-0 flex-col gap-section">
          <PatientVisits patientId={patient.id} />
          <PatientConsultations patientId={patient.id} />
        </div>
      </div>
      <AccessHistory patientId={patient.id} timeZone={timeZone} />
    </PageLayout>
  );
}

export function PatientPage({ patientId }: { patientId: string }) {
  const { t } = useLingui();
  const patient = usePatient(patientId);
  // Never the patient's name: titles stay in the history of shared computers (P6-3).
  usePageTitle(t`Patient record`);

  if (patient.isPending) return <LoadingState label={t`Loading the patient…`} />;
  if (patient.isError) {
    const error = asApiError(patient.error);
    if (isPatientNotFound(error)) return <PatientNotFound />;
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void patient.refetch();
        }}
      />
    );
  }
  return <PatientRecord patient={patient.data} />;
}

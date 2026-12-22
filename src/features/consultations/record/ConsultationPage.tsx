import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { DetailRow } from '@/design-system/patterns/detail-row.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { useBranch, useBranchTimeZone, type Branch } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { ClinicalSummary } from '@/features/clinical-summary/ClinicalSummary.tsx';
import { birthDateWithAge } from '@/features/patients/birth-date.ts';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { PrescriptionSection } from '@/features/prescriptions/editor/PrescriptionSection.tsx';
import { formatDate, formatTime, todayInZone } from '@/lib/datetime/index.ts';
import { LeaveGuard } from '@/lib/leave-guard.tsx';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { useEncounter, type Encounter } from '../api/encounters.ts';
import { VitalSignsIntake } from '../intake/VitalSignsIntake.tsx';
import { PastConsultations } from '../lists/PastConsultations.tsx';
import { DiagnosesEditor } from '../note/DiagnosesEditor.tsx';
import { HandOver } from '../note/HandOver.tsx';
import { SoapNotes } from '../note/SoapNotes.tsx';
import { AmendDialog } from '../signing/AmendDialog.tsx';
import { SignButton } from '../signing/SignButton.tsx';
import { VoidDialog } from '../signing/VoidDialog.tsx';
import { AutosavedField } from './AutosavedField.tsx';
import { ChangedElsewhere } from './ChangedElsewhere.tsx';
import { ConsultationNotFound, isConsultationNotFound } from './ConsultationNotFound.tsx';
import { NotSavedBox } from './NotSavedBox.tsx';
import {
  Amendments,
  ChiefComplaint,
  Diagnoses,
  Notes,
  useMoment,
  VitalSigns,
} from './RecordSections.tsx';
import { useConsultationWrites } from './use-consultation-writes.ts';

type Reread = () => Promise<Encounter>;

function Record({
  encounter,
  branch,
  timeZone,
  clinicZone,
  reread,
}: {
  encounter: Encounter;
  branch: Branch;
  timeZone: string;
  clinicZone: string;
  reread: Reread;
}) {
  const { t } = useLingui();
  const session = useSession();
  const { patient, practitioner, status, startedAt } = encounter;
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  // What a person may change is a field for them while a draft; the rest is text (P10-11).
  const draft = encounter.status === 'draft';
  const intake = draft && can(permissions, 'encounters.intake');
  const documents = draft && can(permissions, 'encounters.document');
  const signs = can(permissions, 'encounters.sign');
  // Only the consultation's own practitioner signs it (P10-15); anyone who signs may void or amend.
  const ownsIt =
    session.status === 'signed-in' && session.membershipId === practitioner.membershipId;
  const mayAmend = status === 'finalized' && signs;
  const [amending, setAmending] = useState<string>();
  const [voiding, setVoiding] = useState(false);
  const signer = practitioner.displayName;
  const writes = useConsultationWrites({ encounter, reread });
  const moment = useMoment(timeZone);
  const sex = { female: t`Female`, male: t`Male`, unknown: t`Not recorded` }[patient.sex];
  const startDay = formatDate({ iso: startedAt, timeZone, style: 'weekday' });
  const startTime = formatTime({ iso: startedAt, timeZone });
  const voidedOn = encounter.voidedAt ? moment(encounter.voidedAt) : undefined;
  const voidReason = encounter.voidReason ?? '';
  const signedOn = encounter.finalizedAt ? moment(encounter.finalizedAt) : undefined;
  const signedBy = encounter.finalizedBy?.fullName ?? '';

  return (
    <PageLayout width="reading">
      <PageHeader title={t`Consultation`} />
      <LeaveGuard shouldBlock={writes.hasUnsaved} beforeLeaving={writes.flushAll} />
      {writes.notSaved.length > 0 && (
        <NotSavedBox entries={writes.notSaved} onAmend={mayAmend ? setAmending : undefined} />
      )}
      {writes.conflict && <ChangedElsewhere conflict={writes.conflict} />}
      {writes.rereadFailure && (
        <ErrorState
          message={messageForError(writes.rereadFailure.error)}
          requestId={writes.rereadFailure.error.requestId}
          onRetry={writes.rereadFailure.retry}
        />
      )}
      {voidedOn && <Alert variant="warning">{t`Voided on ${voidedOn}: ${voidReason}`}</Alert>}
      <section aria-label={t`Patient and visit`} className="flex flex-col gap-3">
        <h2 className="break-words">{patientFullName(patient)}</h2>
        <dl className="flex flex-col gap-3">
          <DetailRow label={t`Patient number`}>{patient.patientNumber}</DetailRow>
          <DetailRow label={t`Sex`}>{sex}</DetailRow>
          <DetailRow label={t`Birth date`}>
            {patient.birthDate === null
              ? t`Not recorded`
              : birthDateWithAge({
                  birthDate: patient.birthDate,
                  today: todayInZone({ timeZone }),
                })}
          </DetailRow>
          <DetailRow label={t`Branch`}>{branch.name}</DetailRow>
          <DetailRow label={t`Practitioner`}>{practitioner.displayName}</DetailRow>
          <DetailRow label={t`Started`}>{t`${startDay} at ${startTime}`}</DetailRow>
          <DetailRow label={t`Status`}>
            <RecordStatus kind="consultation" status={status} />
          </DetailRow>
        </dl>
        {draft && <p>{t`Only ${signer} can sign this consultation.`}</p>}
        {documents && can(permissions, 'directory.read') && (
          <HandOver encounter={encounter} branch={branch} writes={writes} />
        )}
        {signedOn && <p className="font-semibold">{t`Signed by ${signedBy} on ${signedOn}`}</p>}
        {timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
      </section>
      <ClinicalSummary
        patientId={patient.id}
        patientName={patientFullName(patient)}
        timeZone={timeZone}
      />
      <PastConsultations patientId={patient.id} encounterId={encounter.id} />
      {intake ? (
        <AutosavedField
          field="chiefComplaint"
          label={t`Chief complaint`}
          hint={t`In the patient’s own words. Saved as you type.`}
          maxLength={1000}
          encounter={encounter}
          writes={writes}
          timeZone={timeZone}
        />
      ) : (
        <ChiefComplaint encounter={encounter} />
      )}
      {intake ? (
        <VitalSignsIntake encounter={encounter} writes={writes} timeZone={timeZone} />
      ) : (
        <VitalSigns encounter={encounter} timeZone={timeZone} />
      )}
      {documents ? (
        <SoapNotes encounter={encounter} writes={writes} timeZone={timeZone} />
      ) : (
        <Notes encounter={encounter} />
      )}
      {documents ? (
        <DiagnosesEditor encounter={encounter} writes={writes} />
      ) : (
        <Diagnoses encounter={encounter} />
      )}
      <PrescriptionSection
        encounter={encounter}
        writes={writes}
        editable={documents}
        timeZone={timeZone}
      />
      <Amendments
        encounter={encounter}
        timeZone={timeZone}
        footer={
          mayAmend && (
            <div>
              <Button
                variant="secondary"
                onClick={() => {
                  setAmending('');
                }}
              >
                {t`Add an amendment`}
              </Button>
            </div>
          )
        }
      />
      {draft && signs && (
        <div className="flex flex-col gap-4 border-t border-divider pt-6">
          {ownsIt && <SignButton encounter={encounter} writes={writes} />}
          <div>
            <Button
              variant="danger-secondary"
              onClick={() => {
                setVoiding(true);
              }}
            >
              {t`Void consultation`}
            </Button>
          </div>
        </div>
      )}
      {voiding && draft && (
        <VoidDialog
          writes={writes}
          onClose={() => {
            setVoiding(false);
          }}
        />
      )}
      {amending !== undefined && (
        <AmendDialog
          encounterId={encounter.id}
          initialText={amending}
          onClose={() => {
            setAmending(undefined);
          }}
        />
      )}
    </PageLayout>
  );
}

/** Waits for the branch: no time is shown until the zone it is in is known. */
function InBranch({ encounter, reread }: { encounter: Encounter; reread: Reread }) {
  const { t } = useLingui();
  const branch = useBranch(encounter.branchId);
  const clinic = useClinicProfile();
  const timeZone = useBranchTimeZone(encounter.branchId);
  if (branch.data && clinic.data && timeZone) {
    return (
      <Record
        encounter={encounter}
        branch={branch.data}
        timeZone={timeZone}
        clinicZone={clinic.data.timezone}
        reread={reread}
      />
    );
  }
  const failed = branch.isError ? branch : clinic.isError ? clinic : undefined;
  if (!failed) return <LoadingState label={t`Loading the consultation…`} />;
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

/** One consultation (plans/10-consultations.md, P10-7). Opening it is written to the audit log. */
export function ConsultationPage({ encounterId }: { encounterId: string }) {
  const { t } = useLingui();
  // Never a patient's name: tab titles stay in the history of shared computers (Q25).
  usePageTitle(t`Consultation`);
  const encounter = useEncounter(encounterId);

  if (encounter.isPending) return <LoadingState label={t`Loading the consultation…`} />;
  if (!encounter.data) {
    const error = asApiError(encounter.error);
    if (isConsultationNotFound(error)) return <ConsultationNotFound />;
    // A 500 can mean the read could not be logged: it is tried again only when asked (P10-2).
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void encounter.refetch();
        }}
      />
    );
  }
  const reread: Reread = async () => {
    const answer = await encounter.refetch({ throwOnError: true });
    if (!answer.data) throw asApiError(answer.error);
    return answer.data;
  };
  return <InBranch encounter={encounter.data} reread={reread} />;
}

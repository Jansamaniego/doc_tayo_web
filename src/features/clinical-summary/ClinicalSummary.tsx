import { useLingui } from '@lingui/react/macro';
import { useId, useState, type ReactNode } from 'react';

import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { todayInZone } from '@/lib/datetime/index.ts';
import { can } from '@/lib/permissions.ts';

import {
  useClinicalSummary,
  type ClinicalSummary as Summary,
  type NewEntry,
} from './api/clinical-summary.ts';
import { StatusChangeDialog, type ChangeRequest } from './status/StatusChangeDialog.tsx';
import { EntryDialog } from './record/EntryDialog.tsx';
import { NoKnownAllergies } from './record/NoKnownAllergies.tsx';
import { useEntryForms, type Section } from './record/use-entry-forms.ts';
import { AllergySection } from './sections/AllergySection.tsx';
import { ConditionSection } from './sections/ConditionSection.tsx';
import { HistorySection } from './sections/HistorySection.tsx';
import { MedicationSection } from './sections/MedicationSection.tsx';

/** What the person may record here (P10-41): nothing on an archived patient. */
interface Rights {
  intake: boolean;
  document: boolean;
}

function Contents({
  summary,
  patientId,
  patientName,
  timeZone,
  startOpen,
  rights,
  onReread,
  includeEnteredInError,
  onIncludeEnteredInErrorChange,
}: {
  summary: Summary;
  patientId: string;
  patientName: string;
  timeZone: string;
  startOpen: boolean;
  rights: Rights;
  onReread: () => void;
  includeEnteredInError: boolean;
  onIncludeEnteredInErrorChange: (include: boolean) => void;
}) {
  const { t } = useLingui();
  const forms = useEntryForms();
  const [changing, setChanging] = useState<ChangeRequest>();
  /** One status-change button of one entry: the word, and for a screen reader which entry. */
  const action = (label: string, request: ChangeRequest): ReactNode => (
    <Button
      variant="secondary"
      onClick={() => {
        setChanging(request);
      }}
    >
      {label} <span className="sr-only">{t`for ${request.name}`}</span>
    </Button>
  );
  const inError = (
    section: NewEntry['section'],
    entry: { id: string; version: number },
    name: string,
  ): ReactNode =>
    action(t`Entered in error`, {
      kind: 'entered-in-error',
      section,
      entryId: entry.id,
      version: entry.version,
      name,
    });
  // Only a doctor takes an entry off a list (`encounters.document`, P10-43).
  const may = rights.document;
  const [open, setOpen] = useState(startOpen);
  const [adding, setAdding] = useState<Section>();
  const restId = useId();
  const count = summary.conditions.length + summary.medications.length + summary.history.length;
  const add = (section: Section, may: boolean): ReactNode =>
    may && (
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setAdding(section);
          }}
        >
          {forms[section].title}
        </Button>
      </div>
    );

  return (
    <>
      <AllergySection
        summary={summary}
        timeZone={timeZone}
        actions={
          may
            ? (allergy) => (
                <>
                  {allergy.status === 'active' &&
                    action(t`No longer applies`, {
                      kind: 'inactivate',
                      entryId: allergy.id,
                      version: allergy.version,
                      name: allergy.substance,
                    })}
                  {inError('allergies', allergy, allergy.substance)}
                </>
              )
            : undefined
        }
        footer={
          rights.intake && (
            <div className="flex flex-wrap gap-3">
              <NoKnownAllergies
                patientId={patientId}
                patientName={patientName}
                allergyState={summary.allergyState}
                onReread={onReread}
              />
              {add('allergies', true)}
            </div>
          )
        }
      />
      <div>
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-controls={restId}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open
            ? t`Hide conditions, medications and history`
            : t`Show conditions, medications and history (${count})`}
        </Button>
      </div>
      <div id={restId} hidden={!open} className="flex flex-col gap-6">
        {open && (
          <>
            <ConditionSection
              conditions={summary.conditions}
              timeZone={timeZone}
              actions={
                may
                  ? (condition) => (
                      <>
                        {condition.status === 'active' &&
                          action(t`Resolved`, {
                            kind: 'resolve',
                            entryId: condition.id,
                            version: condition.version,
                            name: condition.description,
                            start: condition.onset,
                          })}
                        {inError('conditions', condition, condition.description)}
                      </>
                    )
                  : undefined
              }
              footer={add('conditions', rights.document)}
            />
            <MedicationSection
              medications={summary.medications}
              timeZone={timeZone}
              actions={
                may
                  ? (medication) => (
                      <>
                        {medication.status === 'current' &&
                          action(t`Stopped`, {
                            kind: 'stop',
                            entryId: medication.id,
                            version: medication.version,
                            name: medication.genericName,
                            start: medication.startedOn,
                          })}
                        {inError('medications', medication, medication.genericName)}
                      </>
                    )
                  : undefined
              }
              footer={add('medications', rights.intake)}
            />
            <HistorySection
              history={summary.history}
              timeZone={timeZone}
              actions={may ? (entry) => inError('history', entry, entry.description) : undefined}
              footer={add('history', rights.intake)}
            />
          </>
        )}
      </div>
      <Checkbox
        label={t`Show entries entered in error`}
        checked={includeEnteredInError}
        onCheckedChange={(checked) => {
          onIncludeEnteredInErrorChange(checked === true);
        }}
      />
      {changing && (
        <StatusChangeDialog
          request={changing}
          patientId={patientId}
          today={todayInZone({ timeZone })}
          onReread={onReread}
          onClose={() => {
            setChanging(undefined);
          }}
        />
      )}
      {adding && (
        <EntryDialog
          form={forms[adding]}
          patientId={patientId}
          summary={summary}
          today={todayInZone({ timeZone })}
          onReread={onReread}
          onClose={() => {
            setAdding(undefined);
          }}
        />
      )}
    </>
  );
}

/**
 * The patient's clinical summary (plans/10-consultations.md, P10-37 to P10-40), for clinical roles
 * only: allergies first, then conditions, medications and history. Mounting it reads the summary,
 * which is written to the clinic's audit log; a failed read never shows an empty summary.
 */
export function ClinicalSummary({
  patientId,
  patientName,
  timeZone,
  startOpen = false,
  readOnly = false,
}: {
  patientId: string;
  /** Named when "no known allergies" is confirmed. */
  patientName: string;
  /** For the days entries were recorded on; undefined while it is not known yet. */
  timeZone: string | undefined;
  /** Conditions, medications and history shown at once (the patient page on a wide screen). */
  startOpen?: boolean;
  /** Nothing can be recorded (an archived patient). */
  readOnly?: boolean;
}) {
  const { t } = useLingui();
  const headingId = useId();
  const session = useSession();
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  const clinical = can(permissions, 'encounters.read');
  const rights: Rights = {
    intake: !readOnly && can(permissions, 'encounters.intake'),
    document: !readOnly && can(permissions, 'encounters.document'),
  };
  const [includeEnteredInError, setIncludeEnteredInError] = useState(false);
  const summary = useClinicalSummary({ patientId, includeEnteredInError, enabled: clinical });
  if (!clinical) return null;

  let body;
  if (summary.data && timeZone) {
    body = (
      <Contents
        summary={summary.data}
        patientId={patientId}
        patientName={patientName}
        timeZone={timeZone}
        startOpen={startOpen}
        rights={rights}
        onReread={() => {
          void summary.refetch();
        }}
        includeEnteredInError={includeEnteredInError}
        onIncludeEnteredInErrorChange={setIncludeEnteredInError}
      />
    );
  } else if (summary.isError) {
    const error = asApiError(summary.error);
    // A 500 may mean the read could not be logged: it is read again only when asked.
    body = (
      <ErrorState
        message={t`The clinical summary could not be loaded.`}
        requestId={error.requestId}
        onRetry={() => {
          void summary.refetch();
        }}
      />
    );
  } else {
    body = <LoadingState label={t`Loading the clinical summary…`} />;
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id={headingId} className="text-h3">
        {t`Clinical summary`}
      </h2>
      {body}
    </section>
  );
}

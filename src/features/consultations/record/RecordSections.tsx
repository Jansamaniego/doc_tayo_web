import { useLingui } from '@lingui/react/macro';
import { createContext, useContext, useId, type ReactNode } from 'react';

import { StatusPill } from '@/design-system/components/badge.tsx';
import { usePatient } from '@/features/patients/api/patients.ts';
import { formatDate, formatTime, isSameDayInZone } from '@/lib/datetime/index.ts';

import type { Encounter } from '../api/encounters.ts';
import { vitalSignsLines } from '../vital-signs-display.ts';

/** The date of the past visit whose record is being shown, if it is one. */
const PastVisitDate = createContext<string | undefined>(undefined);

/**
 * The sections inside belong to a past visit read beside today's: they sit lower in the outline and
 * carry its date, so no two parts of the page share a name (P10-25).
 */
export function PastVisit({ date, children }: { date: string; children: ReactNode }) {
  return <PastVisitDate value={date}>{children}</PastVisitDate>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  const date = useContext(PastVisitDate);
  if (date !== undefined) {
    return (
      <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-divider pt-4">
        <h4 id={id} className="text-label font-bold">{`${title}, ${date}`}</h4>
        {children}
      </section>
    );
  }
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** "Dec 7, 2026 at 9:30 AM", in the branch's zone. */
export function useMoment(timeZone: string): (iso: string) => string {
  const { t } = useLingui();
  return (iso) => {
    const day = formatDate({ iso, timeZone, style: 'medium' });
    const time = formatTime({ iso, timeZone });
    return t`${day} at ${time}`;
  };
}

/** Allergies first: they are checked before anything else (not a medical record, not logged). */
export function Allergies({ patientId }: { patientId: string }) {
  const { t } = useLingui();
  const patient = usePatient(patientId);
  return (
    <Section title={t`Allergies`}>
      <p className="whitespace-pre-wrap break-words text-body-lg font-semibold">
        {patient.data
          ? (patient.data.allergies ?? t`None recorded`)
          : patient.isError
            ? t`The allergies could not be loaded. Check the patient record.`
            : t`Loading…`}
      </p>
    </Section>
  );
}

/** Clinical text as written: line breaks kept, nothing interpreted. */
function Text({ value, empty }: { value: string | null; empty: string }) {
  return value === null ? (
    <p className="text-ink-muted">{empty}</p>
  ) : (
    <p className="whitespace-pre-wrap break-words">{value}</p>
  );
}

export function ChiefComplaint({ encounter }: { encounter: Encounter }) {
  const { t } = useLingui();
  return (
    <Section title={t`Chief complaint`}>
      <Text value={encounter.chiefComplaint} empty={t`Not recorded`} />
    </Section>
  );
}

export type VitalSignsSet = Encounter['vitalSigns'][number];

export function VitalSigns({
  encounter,
  timeZone,
  actions,
  footer,
}: {
  encounter: Encounter;
  timeZone: string;
  /** Buttons for one set, given when it was measured as shown. */
  actions?: (set: VitalSignsSet, when: string) => ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useLingui();
  const moment = useMoment(timeZone);
  return (
    <Section title={t`Vital signs`}>
      {encounter.vitalSigns.length === 0 ? (
        <p className="text-ink-muted">{t`No vital signs recorded`}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {encounter.vitalSigns.map((set) => {
            const when = isSameDayInZone({
              first: set.measuredAt,
              second: encounter.startedAt,
              timeZone,
            })
              ? formatTime({ iso: set.measuredAt, timeZone })
              : moment(set.measuredAt);
            const who = set.recordedBy.fullName;
            return (
              <li key={set.id} className="flex flex-col gap-2 rounded-md border border-divider p-4">
                <p className="font-semibold">{t`${when}, recorded by ${who}`}</p>
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {vitalSignsLines(set).map(({ label, shown, spoken }) => (
                    <div key={label} className="flex flex-col">
                      <dt className="text-small text-ink-muted">{label}</dt>
                      <dd className="font-semibold">
                        {shown === spoken ? (
                          shown
                        ) : (
                          <>
                            <span aria-hidden="true">{shown}</span>
                            <span className="sr-only">{spoken}</span>
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                {actions && <div className="flex flex-wrap gap-3">{actions(set, when)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {footer}
    </Section>
  );
}

export function Notes({ encounter }: { encounter: Encounter }) {
  const { t } = useLingui();
  const notes = [
    { title: t`Subjective`, value: encounter.subjective },
    { title: t`Objective`, value: encounter.objective },
    { title: t`Assessment`, value: encounter.assessment },
    { title: t`Plan`, value: encounter.plan },
  ];
  return notes.map(({ title, value }) => (
    <Section key={title} title={title}>
      <Text value={value} empty={t`Not written yet`} />
    </Section>
  ));
}

export type Diagnosis = Encounter['diagnoses'][number];

export function Diagnoses({
  encounter,
  actions,
  footer,
}: {
  encounter: Encounter;
  /** Buttons for one diagnosis. */
  actions?: (diagnosis: Diagnosis) => ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <Section title={t`Diagnoses`}>
      {encounter.diagnoses.length === 0 ? (
        <p className="text-ink-muted">{t`No diagnoses yet`}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {encounter.diagnoses.map((diagnosis) => (
            <li key={diagnosis.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="break-words font-semibold">{diagnosis.description}</span>
              <span className="text-ink-secondary">{diagnosis.icd10Code ?? t`No code`}</span>
              {diagnosis.isPrimary && <StatusPill status="info">{t`Primary`}</StatusPill>}
              {actions && <div className="flex w-full flex-wrap gap-3">{actions(diagnosis)}</div>}
            </li>
          ))}
        </ul>
      )}
      {footer}
    </Section>
  );
}

/** Corrections after signing, oldest first, beside the note and never merged into it. */
export function Amendments({
  encounter,
  timeZone,
  footer,
}: {
  encounter: Encounter;
  timeZone: string;
  /** For example "Add an amendment"; without it, no amendments means no section. */
  footer?: ReactNode;
}) {
  const { t } = useLingui();
  const moment = useMoment(timeZone);
  if (encounter.amendments.length === 0 && !footer) return null;
  return (
    <Section title={t`Amendments`}>
      <ul className="flex flex-col gap-4">
        {encounter.amendments.map((amendment) => {
          const reason = amendment.reason;
          return (
            <li key={amendment.id} className="flex flex-col gap-1 border-l-4 border-divider pl-4">
              <p className="whitespace-pre-wrap break-words">{amendment.text}</p>
              <p className="text-small text-ink-secondary">{t`Reason: ${reason}`}</p>
              <p className="text-small text-ink-secondary">
                {`${amendment.author.fullName}, ${moment(amendment.createdAt)}`}
              </p>
            </li>
          );
        })}
      </ul>
      {footer}
    </Section>
  );
}

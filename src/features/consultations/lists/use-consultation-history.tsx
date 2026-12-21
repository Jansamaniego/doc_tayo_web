import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { branchTimeZone, useBranches } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { formatDate, formatTime } from '@/lib/datetime/index.ts';

import { usePatientEncounters, type EncounterHistory } from '../api/encounters.ts';

/** The most the API gives at once. */
const ALL_BRANCHES = 100;

/**
 * One page of a patient's history and how each consultation in it is described, for the patient page
 * and the consultation page alike. Mounting it reads the history, which is logged.
 */
export function useConsultationHistory({
  patientId,
  page,
  pageSize,
  includeVoided,
}: {
  patientId: string;
  page: number;
  pageSize: number;
  includeVoided: boolean;
}) {
  const { t } = useLingui();
  const history = usePatientEncounters({ patientId, page, pageSize, includeVoided, enabled: true });
  // Deactivated branches too: an old consultation may have been at one.
  const branches = useBranches({ status: 'all', pageSize: ALL_BRANCHES });
  const clinic = useClinicProfile();
  const clinicZone = clinic.data?.timezone;
  const branchOf = (row: EncounterHistory) =>
    branches.data?.data.find((branch) => branch.id === row.branch.id);

  /** "Mon, Dec 7, 2026, 9:05 AM" in the branch's zone. No time is shown in a guessed zone. */
  function startedLabel(row: EncounterHistory): string {
    const timeZone = branchTimeZone({ branch: branchOf(row), clinicZone });
    if (!timeZone) return t`Time not available`;
    const date = formatDate({ iso: row.startedAt, timeZone, style: 'weekday' });
    const time = formatTime({ iso: row.startedAt, timeZone });
    return `${date}, ${time}`;
  }

  /** The labelled parts of one consultation; `when` draws its start (a link, or plain text). */
  const columns = (when: (row: EncounterHistory) => ReactNode) => [
    { id: 'when', header: t`Started`, cell: when },
    {
      id: 'branch',
      header: t`Branch`,
      cell: (row: EncounterHistory) => {
        const zone = branchOf(row)?.timezone;
        return zone && zone !== clinicZone ? `${row.branch.name} (${zone})` : row.branch.name;
      },
    },
    {
      id: 'practitioner',
      header: t`Practitioner`,
      cell: (row: EncounterHistory) => row.practitioner.displayName,
    },
    {
      id: 'status',
      header: t`Status`,
      cell: (row: EncounterHistory) => <RecordStatus kind="consultation" status={row.status} />,
    },
    {
      id: 'complaint',
      header: t`Chief complaint`,
      cell: (row: EncounterHistory) => (
        <span className="whitespace-pre-wrap break-words">
          {row.chiefComplaint ?? t`Not recorded`}
        </span>
      ),
    },
    {
      id: 'diagnoses',
      header: t`Diagnoses`,
      cell: (row: EncounterHistory) =>
        row.diagnoses.length === 0 ? (
          t`No diagnoses yet`
        ) : (
          // Lines, not a nested list: each consultation is already an item of one.
          <span className="flex flex-col gap-1">
            {row.diagnoses.map((diagnosis, index) => {
              const { description, icd10Code } = diagnosis;
              const named = icd10Code ? `${description} (${icd10Code})` : description;
              return (
                <span key={index} className="break-words">
                  {diagnosis.isPrimary ? t`${named}, primary` : named}
                </span>
              );
            })}
          </span>
        ),
    },
    {
      id: 'amendments',
      header: t`Amendments`,
      cell: (row: EncounterHistory) =>
        row.amendmentCount === 0
          ? t`None`
          : plural(row.amendmentCount, { one: '# amendment', other: '# amendments' }),
    },
  ];

  const failed = [history, branches, clinic].find((query) => query.isError && !query.data);

  return {
    history,
    columns,
    startedLabel,
    loading: history.isPending || branches.isPending || clinic.isPending,
    /** A failed history read may be a log that could not be written: read again only when asked. */
    error: failed
      ? {
          message: messageForError(asApiError(failed.error)),
          requestId: asApiError(failed.error).requestId,
          onRetry: () => {
            void failed.refetch();
          },
        }
      : undefined,
  };
}

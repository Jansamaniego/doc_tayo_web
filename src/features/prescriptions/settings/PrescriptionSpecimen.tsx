import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { useBranches } from '@/features/clinic/api/branches.ts';
import type { Practitioner } from '@/features/practitioners/api/practitioners.ts';

import { usePrescriptionSpecimen } from '../api/template.ts';
import { PrescriptionSheet } from '../print/PrescriptionSheet.tsx';

/** The most the API gives at once: more branches than this is not a clinic this app serves. */
const ALL_BRANCHES = 100;

/**
 * What the saved template prints (P10-57): the sheet of an invented patient, at one of the doctor's
 * branches (the ones their schedule names; with no schedule, every active branch).
 */
export function PrescriptionSpecimen({ practitioner }: { practitioner: Practitioner }) {
  const { t } = useLingui();
  const branches = useBranches({ status: 'all', pageSize: ALL_BRANCHES });
  const scheduled = new Set(practitioner.schedule.map((block) => block.branchId));
  const offered = (branches.data?.data ?? []).filter((branch) =>
    scheduled.size > 0 ? scheduled.has(branch.id) : branch.isActive,
  );
  const [chosen, setChosen] = useState('');
  // The first branch until the person picks another that is still offered.
  const branchId = offered.find((branch) => branch.id === chosen)?.id ?? offered[0]?.id ?? '';
  const specimen = usePrescriptionSpecimen({ profileId: practitioner.id, branchId });

  if (branches.isError) {
    const error = asApiError(branches.error);
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void branches.refetch();
        }}
      />
    );
  }
  if (branches.isPending) return <LoadingState label={t`Loading the specimen…`} />;
  if (offered.length === 0) {
    return <p>{t`There is no branch to show a specimen for.`}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <SelectField
        label={t`Branch`}
        options={offered.map((branch) => ({ value: branch.id, label: branch.name }))}
        value={branchId}
        onChange={setChosen}
      />
      <p className="text-ink-secondary">{t`The specimen shows the saved settings.`}</p>
      {specimen.isError ? (
        <ErrorState
          message={messageForError(asApiError(specimen.error))}
          requestId={asApiError(specimen.error).requestId}
          onRetry={() => {
            void specimen.refetch();
          }}
        />
      ) : specimen.data ? (
        <PrescriptionSheet document={specimen.data} />
      ) : (
        <LoadingState label={t`Loading the specimen…`} />
      )}
    </div>
  );
}

import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';

import { ChangedMeanwhile, type OtherChange } from '@/lib/changed-meanwhile.tsx';

import type { EncounterChanges } from '../api/encounters.ts';
import type { SavedText } from './AutosavedField.tsx';
import type { WriteConflict } from './use-consultation-writes.ts';

/** "Someone else saved first" (P10-9): what changed elsewhere, marking what the person changed too. */
export function ChangedElsewhere({ conflict }: { conflict: WriteConflict }) {
  const { t } = useLingui();
  const { before, after, mine } = conflict;
  const empty = t`empty`;
  const texts: [SavedText, string][] = [
    ['chiefComplaint', t`Chief complaint`],
    ['subjective', t`Subjective`],
    ['objective', t`Objective`],
    ['assessment', t`Assessment`],
    ['plan', t`Plan`],
  ];
  const changes: OtherChange[] = texts
    .filter(([key]) => before[key] !== after[key])
    .map(([key, label]) => {
      const sent: EncounterChanges[SavedText] = mine[key];
      return {
        key,
        label,
        was: before[key] ?? empty,
        is: after[key] ?? empty,
        alsoMine: sent !== undefined && sent !== after[key],
      };
    });
  const sets = (count: number) =>
    count === 0 ? t`none` : plural(count, { one: '# set', other: '# sets' });
  if (before.vitalSigns.length !== after.vitalSigns.length) {
    changes.push({
      key: 'vitalSigns',
      label: t`Vital signs`,
      was: sets(before.vitalSigns.length),
      is: sets(after.vitalSigns.length),
      alsoMine: false,
    });
  }
  const diagnoses = (count: number) =>
    count === 0 ? t`none` : plural(count, { one: '# diagnosis', other: '# diagnoses' });
  if (before.diagnoses.length !== after.diagnoses.length) {
    changes.push({
      key: 'diagnoses',
      label: t`Diagnoses`,
      was: diagnoses(before.diagnoses.length),
      is: diagnoses(after.diagnoses.length),
      alsoMine: false,
    });
  }
  if (before.practitioner.membershipId !== after.practitioner.membershipId) {
    changes.push({
      key: 'practitioner',
      label: t`Practitioner`,
      was: before.practitioner.displayName,
      is: after.practitioner.displayName,
      alsoMine: false,
    });
  }
  return (
    <ChangedMeanwhile
      title={t`Someone else changed this consultation while you were working`}
      changes={changes}
      unchanged={t`Nothing shown here changed. Your text is still in its field: press Save again to save it.`}
    />
  );
}

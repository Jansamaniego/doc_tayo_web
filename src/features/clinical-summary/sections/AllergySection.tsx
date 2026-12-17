import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { StatusPill, type Status } from '@/design-system/components/badge.tsx';
import { formatDate } from '@/lib/datetime/index.ts';
import { formatPartialDate } from '@/lib/datetime/partial-date.ts';

import type { Allergy, ClinicalSummary } from '../api/clinical-summary.ts';
import { isMovedAllergy } from '../moved-allergy.ts';
import { Actions, Entry, Heading, Line, Part, RecordedBy, StatusReason } from './EntryParts.tsx';

/**
 * Allergies first, in three states that never look alike: an empty list is not "no allergies"
 * (plans/10-consultations.md, P10-38).
 */
export function AllergySection({
  summary,
  timeZone,
  footer,
  actions,
}: {
  summary: ClinicalSummary;
  timeZone: string;
  /** The buttons of someone who may record. */
  footer?: ReactNode;
  /** The status changes one allergy offers. */
  actions?: ((allergy: Allergy) => ReactNode) | undefined;
}) {
  const { t } = useLingui();
  const confirmed = summary.noKnownAllergiesAt
    ? formatDate({ iso: summary.noKnownAllergiesAt, timeZone, style: 'medium' })
    : '';
  const severity: Record<Allergy['severity'], { status: Status; label: string }> = {
    severe: { status: 'danger', label: t`Severe` },
    moderate: { status: 'warning', label: t`Moderate` },
    mild: { status: 'neutral', label: t`Mild` },
    unknown: { status: 'neutral', label: t`Severity not known` },
  };
  const category: Record<Allergy['category'], string> = {
    medication: t`Medication`,
    food: t`Food`,
    environment: t`Environment`,
    other: t`Other`,
  };

  return (
    <Part title={t`Allergies`}>
      {summary.allergyState === 'not_assessed' && (
        <div className="flex flex-col gap-1">
          <p className="text-body-lg font-semibold">{t`Allergies not yet asked`}</p>
          <p>{t`Ask the patient and record what they say.`}</p>
        </div>
      )}
      {summary.allergyState === 'no_known_allergies' && (
        <p className="text-body-lg font-semibold">
          {t`No known allergies (confirmed ${confirmed})`}
        </p>
      )}
      {summary.allergies.length > 0 && (
        <ul className="flex flex-col gap-3">
          {summary.allergies.map((allergy) => {
            const moved = isMovedAllergy(allergy);
            const { status, label } = severity[allergy.severity];
            const reaction = allergy.reaction ?? '';
            const onset = allergy.onset ? formatPartialDate(allergy.onset) : '';
            return (
              <Entry
                key={allergy.id}
                alert={allergy.status === 'active' && allergy.severity === 'severe'}
              >
                <Heading name={allergy.substance} struck={allergy.status === 'entered_in_error'}>
                  <StatusPill status={status}>{label}</StatusPill>
                  {moved && <StatusPill status="warning">{t`Needs review`}</StatusPill>}
                  {allergy.status === 'inactive' && (
                    <StatusPill status="neutral">{t`No longer applies`}</StatusPill>
                  )}
                </Heading>
                <p>{category[allergy.category]}</p>
                {allergy.reaction !== null && <Line>{t`Reaction: ${reaction}`}</Line>}
                {allergy.onset !== null && <p>{t`Since ${onset}`}</p>}
                {moved ? (
                  <p className="font-semibold">
                    {t`Moved from the old allergies field. Check it with the patient, then mark it entered in error and record it properly.`}
                  </p>
                ) : (
                  allergy.notes !== null && <Line>{allergy.notes}</Line>
                )}
                <StatusReason reason={allergy.statusReason} />
                <RecordedBy entry={allergy} timeZone={timeZone} />
                <Actions hidden={allergy.status === 'entered_in_error'}>
                  {actions?.(allergy)}
                </Actions>
              </Entry>
            );
          })}
        </ul>
      )}
      {footer}
    </Part>
  );
}

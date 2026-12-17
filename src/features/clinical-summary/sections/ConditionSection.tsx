import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { StatusPill } from '@/design-system/components/badge.tsx';
import { formatPartialDate } from '@/lib/datetime/partial-date.ts';

import type { Condition } from '../api/clinical-summary.ts';
import {
  Actions,
  Empty,
  Entry,
  Heading,
  Line,
  Part,
  RecordedBy,
  StatusReason,
} from './EntryParts.tsx';

/** The problem list: active first, then resolved, as the API sends it. */
export function ConditionSection({
  conditions,
  timeZone,
  footer,
  actions,
}: {
  conditions: Condition[];
  timeZone: string;
  /** The button of someone who may record. */
  footer?: ReactNode;
  /** The status changes one entry offers. */
  actions?: ((entry: Condition) => ReactNode) | undefined;
}) {
  const { t } = useLingui();
  return (
    <Part title={t`Conditions`}>
      {conditions.length === 0 ? (
        <Empty>{t`No conditions recorded`}</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {conditions.map((condition) => {
            const name = condition.icd10Code
              ? `${condition.description} (${condition.icd10Code})`
              : condition.description;
            const onset = condition.onset ? formatPartialDate(condition.onset) : '';
            const resolvedOn = condition.resolvedOn ? formatPartialDate(condition.resolvedOn) : '';
            return (
              <Entry key={condition.id}>
                <Heading name={name} struck={condition.status === 'entered_in_error'}>
                  {condition.status === 'active' && (
                    <StatusPill status="info">{t`Active`}</StatusPill>
                  )}
                  {condition.status === 'resolved' && (
                    <StatusPill status="neutral">
                      {resolvedOn ? t`Resolved ${resolvedOn}` : t`Resolved`}
                    </StatusPill>
                  )}
                </Heading>
                {condition.onset !== null && <p>{t`Since ${onset}`}</p>}
                {condition.notes !== null && <Line>{condition.notes}</Line>}
                <StatusReason reason={condition.statusReason} />
                <RecordedBy entry={condition} timeZone={timeZone} />
                <Actions hidden={condition.status === 'entered_in_error'}>
                  {actions?.(condition)}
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

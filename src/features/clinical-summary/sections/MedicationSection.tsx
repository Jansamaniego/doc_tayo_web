import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { StatusPill } from '@/design-system/components/badge.tsx';
import { formatPartialDate } from '@/lib/datetime/partial-date.ts';

import type { Medication } from '../api/clinical-summary.ts';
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

/** What the patient takes: current first, then stopped, as the API sends it. */
export function MedicationSection({
  medications,
  timeZone,
  footer,
  actions,
}: {
  medications: Medication[];
  timeZone: string;
  /** The button of someone who may record. */
  footer?: ReactNode;
  /** The status changes one entry offers. */
  actions?: ((entry: Medication) => ReactNode) | undefined;
}) {
  const { t } = useLingui();
  return (
    <Part title={t`Medications`}>
      {medications.length === 0 ? (
        <Empty>{t`No medications recorded`}</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {medications.map((medication) => {
            const name = [
              medication.genericName,
              medication.brandName ? `(${medication.brandName})` : '',
              medication.strength ?? '',
            ]
              .filter(Boolean)
              .join(' ');
            const startedOn = medication.startedOn ? formatPartialDate(medication.startedOn) : '';
            const stoppedOn = medication.stoppedOn ? formatPartialDate(medication.stoppedOn) : '';
            return (
              <Entry key={medication.id}>
                <Heading name={name} struck={medication.status === 'entered_in_error'}>
                  {medication.status === 'current' && (
                    <StatusPill status="info">{t`Current`}</StatusPill>
                  )}
                  {medication.status === 'stopped' && (
                    <StatusPill status="neutral">
                      {stoppedOn ? t`Stopped ${stoppedOn}` : t`Stopped`}
                    </StatusPill>
                  )}
                </Heading>
                {medication.instructions !== null && <Line>{medication.instructions}</Line>}
                {medication.startedOn !== null && <p>{t`Started ${startedOn}`}</p>}
                {medication.notes !== null && <Line>{medication.notes}</Line>}
                <StatusReason reason={medication.statusReason} />
                <RecordedBy entry={medication} timeZone={timeZone} />
                <Actions hidden={medication.status === 'entered_in_error'}>
                  {actions?.(medication)}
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

import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { formatPartialDate } from '@/lib/datetime/partial-date.ts';

import type { HistoryEntry } from '../api/clinical-summary.ts';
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

/** Past, family and social history, by category then latest first, as the API sends it. */
export function HistorySection({
  history,
  timeZone,
  footer,
  actions,
}: {
  history: HistoryEntry[];
  timeZone: string;
  /** The button of someone who may record. */
  footer?: ReactNode;
  /** The status changes one entry offers. */
  actions?: ((entry: HistoryEntry) => ReactNode) | undefined;
}) {
  const { t } = useLingui();
  const category: Record<HistoryEntry['category'], string> = {
    surgery: t`Surgery`,
    hospitalisation: t`Hospital stay`,
    family: t`Family`,
    social: t`Social`,
    other: t`Other`,
  };
  return (
    <Part title={t`History`}>
      {history.length === 0 ? (
        <Empty>{t`No history recorded`}</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {history.map((entry) => {
            const relative = entry.relative ?? '';
            return (
              <Entry key={entry.id}>
                <p className="text-small font-semibold text-ink-secondary">
                  {category[entry.category]}
                </p>
                <Heading name={entry.description} struck={entry.status === 'entered_in_error'} />
                {entry.relative !== null && <p>{t`Relative: ${relative}`}</p>}
                {entry.occurredOn !== null && <p>{formatPartialDate(entry.occurredOn)}</p>}
                {entry.notes !== null && <Line>{entry.notes}</Line>}
                <StatusReason reason={entry.statusReason} />
                <RecordedBy entry={entry} timeZone={timeZone} />
                <Actions hidden={entry.status === 'entered_in_error'}>{actions?.(entry)}</Actions>
              </Entry>
            );
          })}
        </ul>
      )}
      {footer}
    </Part>
  );
}

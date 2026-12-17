import { useLingui } from '@lingui/react/macro';
import { useId, type ReactNode } from 'react';

import { StatusPill } from '@/design-system/components/badge.tsx';
import { formatDate } from '@/lib/datetime/index.ts';
import { cn } from '@/lib/cn.ts';

/** One part of the summary (Allergies, Conditions, …): a titled region of its own. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-body-lg font-bold">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** One entry of a list; `alert` for one to notice first (a severe allergy). */
export function Entry({ alert = false, children }: { alert?: boolean; children: ReactNode }) {
  return (
    <li
      className={cn(
        'flex flex-col gap-1 rounded-md p-4',
        alert ? 'border-2 border-danger-border bg-danger-bg' : 'border border-divider',
      )}
    >
      {children}
    </li>
  );
}

/**
 * The entry's main words, then its pills. An entry entered in error is struck through and says so in
 * words, never by its style alone (P10-44).
 */
export function Heading({
  name,
  struck = false,
  children,
}: {
  name: string;
  struck?: boolean;
  children?: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={cn('break-words font-semibold', struck && 'line-through')}>{name}</span>
      {struck && <StatusPill status="neutral">{t`Entered in error`}</StatusPill>}
      {children}
    </p>
  );
}

/** The buttons of one entry; none once it is entered in error. */
export function Actions({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  if (hidden || !children) return null;
  return <div className="flex flex-wrap gap-3 pt-2">{children}</div>;
}

/** Text as written: line breaks kept, nothing interpreted. */
export function Line({ children }: { children: ReactNode }) {
  return <p className="whitespace-pre-wrap break-words">{children}</p>;
}

/** Who entered it, and on which day in the clinic's (or branch's) zone. */
export function RecordedBy({
  entry,
  timeZone,
}: {
  entry: { recordedBy: { fullName: string }; createdAt: string };
  timeZone: string;
}) {
  const { t } = useLingui();
  const name = entry.recordedBy.fullName;
  const day = formatDate({ iso: entry.createdAt, timeZone, style: 'medium' });
  return <p className="text-small text-ink-secondary">{t`Recorded by ${name}, ${day}`}</p>;
}

/** Why it was taken off the list, when it was. */
export function StatusReason({ reason }: { reason: string | null }) {
  const { t } = useLingui();
  if (reason === null) return null;
  return <Line>{t`Reason: ${reason}`}</Line>;
}

/** An empty list, said in words. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-ink-muted">{children}</p>;
}

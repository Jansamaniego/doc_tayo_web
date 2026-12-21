import { useLingui } from '@lingui/react/macro';

import { AppLink } from '@/lib/app-link.tsx';
import { formatDate, formatTime } from '@/lib/datetime/index.ts';

import type { AuditEntry } from './api/audit.ts';

/** One recorded event. The record is linked only for what the reader may open (OP-8). */
export function AuditEntryItem({
  entry,
  timeZone,
  linkPatient,
}: {
  entry: AuditEntry;
  timeZone: string;
  linkPatient: boolean;
}) {
  const { t } = useLingui();
  const { occurredAt, actionLabel, actor, changedFields, entityType, entityId } = entry;
  const day = formatDate({ iso: occurredAt, timeZone, style: 'medium' });
  const time = formatTime({ iso: occurredAt, timeZone });
  const fields = changedFields.join(', ');
  const { requestId, ip } = entry;

  return (
    <li className="flex flex-col gap-1 rounded-lg border border-divider bg-surface p-4">
      <p className="font-bold">{actionLabel}</p>
      <p className="whitespace-nowrap text-ink-secondary">{t`${day} at ${time}`}</p>
      <p className="break-words">{actor?.fullName ?? t`System or public link`}</p>
      {fields && <p className="break-words">{t`Changed: ${fields}`}</p>}
      {linkPatient && entityType === 'patient' && entityId && (
        <p>
          <AppLink href={`/patients/${entityId}`}>{t`Open patient record`}</AppLink>
        </p>
      )}
      {(requestId !== null || ip !== null) && (
        <details>
          <summary className="min-h-target cursor-pointer py-2 font-semibold text-link">{t`Details`}</summary>
          {requestId && <p className="[overflow-wrap:anywhere]">{t`Reference: ${requestId}`}</p>}
          {ip && <p className="[overflow-wrap:anywhere]">{t`IP address: ${ip}`}</p>}
        </details>
      )}
    </li>
  );
}

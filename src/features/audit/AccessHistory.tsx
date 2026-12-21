import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useActiveTenantId, useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { formatDate, formatTime } from '@/lib/datetime/index.ts';
import { can } from '@/lib/permissions.ts';

import { retryable, useAccessLog, type AuditEntry } from './api/audit.ts';

/** The API's labels are phrases such as "Opened a consultation": they follow a name in a sentence. */
const inSentence = (label: string): string =>
  /^[A-Z][a-z ]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;

function Sentence({ entry, timeZone }: { entry: AuditEntry; timeZone: string }) {
  const { t } = useLingui();
  const who = entry.actor?.fullName ?? t`System or public link`;
  const what = inSentence(entry.actionLabel);
  const day = formatDate({ iso: entry.occurredAt, timeZone, style: 'medium' });
  const time = formatTime({ iso: entry.occurredAt, timeZone });
  return (
    <li className="break-words border-b border-divider pb-2 last:border-b-0 last:pb-0">
      {t`${who} ${what}`}, <span className="whitespace-nowrap">{`${day}, ${time}`}</span>
    </li>
  );
}

function History({ patientId, timeZone }: { patientId: string; timeZone: string | undefined }) {
  const { t } = useLingui();
  const log = useAccessLog(patientId);
  const entries = log.data?.pages.flatMap((page) => page.data) ?? [];
  const error = log.isError ? asApiError(log.error) : undefined;
  const failed = error && (
    <ErrorState
      message={error.code === 'NOT_FOUND' ? t`This patient was not found.` : messageForError(error)}
      requestId={error.requestId}
      onRetry={
        retryable(error)
          ? () => {
              void (log.data ? log.fetchNextPage() : log.refetch());
            }
          : undefined
      }
    />
  );

  if (!log.data || !timeZone) {
    return failed ?? <LoadingState label={t`Loading the access history…`} />;
  }
  if (entries.length === 0) return <p>{t`Nothing is recorded yet.`}</p>;
  return (
    <>
      <ol aria-label={t`Access history entries`} className="flex flex-col gap-2">
        {entries.map((entry) => (
          <Sentence key={entry.id} entry={entry} timeZone={timeZone} />
        ))}
      </ol>
      {failed}
      {!failed && log.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            loading={log.isFetchingNextPage}
            loadingText={t`Loading…`}
            onClick={() => void log.fetchNextPage()}
          >
            {t`Load more`}
          </Button>
        </div>
      )}
    </>
  );
}

/** Kept apart so that another patient or clinic starts unpressed: each read is logged. */
function Section({ patientId, timeZone }: { patientId: string; timeZone: string | undefined }) {
  const { t } = useLingui();
  const [shown, setShown] = useState(false);
  return (
    <section
      aria-labelledby="access-history"
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id="access-history" className="text-h3">
        {t`Access history`}
      </h2>
      <p className="text-ink-secondary">
        {t`Who opened or changed this patient's record. Looking at this list is recorded too.`}
      </p>
      {shown ? (
        <History patientId={patientId} timeZone={timeZone} />
      ) : (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setShown(true);
            }}
          >
            {t`Show access history`}
          </Button>
        </div>
      )}
    </section>
  );
}

export function AccessHistory({
  patientId,
  timeZone,
}: {
  patientId: string;
  timeZone: string | undefined;
}) {
  const session = useSession();
  const tenantId = useActiveTenantId();
  if (session.status !== 'signed-in' || !can(session.permissions, 'audit.read')) return null;
  return (
    <Section key={`${tenantId ?? ''}:${patientId}`} patientId={patientId} timeZone={timeZone} />
  );
}

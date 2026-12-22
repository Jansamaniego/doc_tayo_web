import { useLingui } from '@lingui/react/macro';
import { CloudOff } from 'lucide-react';
import { useContext } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { isApiError } from '@/api/errors.ts';
import { getEnv } from '@/config/env.ts';
import { ErrorState } from '@/design-system/components/state-views.tsx';
import { CenteredMessage } from '@/design-system/patterns/centered-message.tsx';
import { InShell } from '@/lib/in-shell.ts';

import { StandaloneMain } from './StandaloneMain.tsx';

// Seam for Phase 15 (error monitoring, plan.md Q14): the one place that reports an unexpected error.
// Never send bodies, form values, names or emails; only the user id and the API's requestId.
function reportError({
  error,
  requestId,
}: {
  error: unknown;
  requestId: string | undefined;
}): void {
  if (getEnv().appEnv === 'development') console.error('Unexpected error', { error, requestId });
}

/**
 * Shown when a page fails unexpectedly. The router catches the failure at the page itself, so inside the
 * app shell the menu around it stays usable.
 */
export function RouteErrorPage({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useLingui();
  const inShell = useContext(InShell);
  const requestId = isApiError(error) ? error.requestId : undefined;
  reportError({ error, requestId });
  const message = (
    <CenteredMessage icon={<CloudOff />} title={t`We could not load this page`}>
      <ErrorState
        message={
          isApiError(error) ? messageForError(error) : t`Try again, or come back in a minute.`
        }
        requestId={requestId}
        onRetry={reset}
      />
    </CenteredMessage>
  );
  return inShell ? message : <StandaloneMain>{message}</StandaloneMain>;
}

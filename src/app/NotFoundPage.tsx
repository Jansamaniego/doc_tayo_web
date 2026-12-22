import { Trans, useLingui } from '@lingui/react/macro';
import { MapPinOff } from 'lucide-react';
import { lazy, Suspense, useContext } from 'react';

import { useSession } from '@/api/session/session-store.ts';
import { CenteredMessage } from '@/design-system/patterns/centered-message.tsx';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { InShell } from '@/lib/in-shell.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { StandaloneMain } from './StandaloneMain.tsx';

// The shell is loaded only when a signed-in person reaches a missing page: it is not startup code.
const AuthenticatedShell = lazy(() =>
  import('@/features/shell/AuthenticatedShell.tsx').then((module) => ({
    default: module.AuthenticatedShell,
  })),
);

/** Inside the app shell for a signed-in person, so the way on is the usual menu; centred otherwise. */
export function NotFoundPage() {
  const { t } = useLingui();
  usePageTitle(t`Page not found`);
  const inShell = useContext(InShell);
  const session = useSession();
  const message = (
    <CenteredMessage
      icon={<MapPinOff />}
      title={t`We could not find this page`}
      action={
        <AppButtonLink href="/">
          <Trans>Go to the home page</Trans>
        </AppButtonLink>
      }
    >
      <p>
        <Trans>The address may be wrong, or the page may have moved.</Trans>
      </p>
    </CenteredMessage>
  );
  if (inShell) return message;
  if (session.status === 'signed-in') {
    return (
      <Suspense fallback={null}>
        <AuthenticatedShell>{message}</AuthenticatedShell>
      </Suspense>
    );
  }
  return <StandaloneMain>{message}</StandaloneMain>;
}

import { I18nProvider } from '@lingui/react';
import { useLingui } from '@lingui/react/macro';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { lazy, Suspense, useEffect } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { getSession } from '@/api/session/index.ts';
import { sessionStore, useSession } from '@/api/session/session-store.ts';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { i18n } from '@/i18n/index.ts';

import { createQueryClient } from './query-client.ts';
import { startRefreshOnFocus } from './refresh-on-focus.ts';
import { router } from './router.ts';

// Not needed to show the first screen, so it is not part of the startup JavaScript (plan.md §11). A
// confirmation sent before it arrives waits in the toast store and shows once it is there.
const ToastRegion = lazy(async () => {
  const { ToastRegion: Region } = await import('@/design-system/components/toast.tsx');
  return { default: Region };
});

const queryClient = createQueryClient({
  onForbidden: () => {
    void getSession().refreshPermissions();
  },
  // The session reload notices the lost clinic, and the clinic guard then opens the picker.
  onClinicLost: () => {
    void getSession().refreshPermissions();
  },
  // Another tab switched clinics: read the session again so this tab shows the real one.
  onTenantMismatch: () => {
    void getSession().refreshPermissions();
  },
});

/** The first refresh, once per page load (React runs effects twice in development). */
let booting: Promise<void> | undefined;
function boot(): void {
  booting ??= getSession().boot();
  void booting;
}

function Boot({ children }: { children: React.ReactNode }) {
  const { t } = useLingui();
  const session = useSession();
  useEffect(boot, []);

  if (session.status === 'booting') {
    return (
      <main id="main" className="mx-auto max-w-reading px-4 py-12">
        <LoadingState label={t`Loading…`} />
      </main>
    );
  }
  if (session.status === 'boot-failed') {
    return (
      <main id="main" className="mx-auto max-w-reading px-4 py-12">
        <ErrorState
          message={messageForError(session.error)}
          requestId={session.error.requestId}
          onRetry={() => {
            booting = undefined;
            boot();
          }}
        />
      </main>
    );
  }
  return children;
}

/** Keeps the page in step with the session: guards run again, and nothing cached for a clinic outlives it. */
function SessionSync() {
  const session = useSession();
  const key =
    session.status === 'signed-in'
      ? `in:${session.activeTenantId ?? ''}:${session.platformRole}`
      : session.status;
  useEffect(() => {
    void router.invalidate();
  }, [key]);
  useEffect(
    () =>
      startRefreshOnFocus({
        refreshSession: () => getSession().refreshPermissions(),
        isSignedIn: () => sessionStore.get().status === 'signed-in',
      }),
    [],
  );
  useEffect(
    () =>
      getSession().subscribe(() => {
        queryClient.clear();
      }),
    [],
  );
  return null;
}

export function App() {
  return (
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <Boot>
          <RouterProvider router={router} />
          <SessionSync />
        </Boot>
        <Suspense fallback={null}>
          <ToastRegion />
        </Suspense>
      </QueryClientProvider>
    </I18nProvider>
  );
}

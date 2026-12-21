import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { useBranches, type Branch } from '@/features/clinic/api/branches.ts';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';

/** The most the API gives at once: more branches than this is not a clinic this app serves. */
const ALL_BRANCHES = 100;

/**
 * The day and week views, once the branches and zone are known. Until then (and on a failure) it shows
 * the page heading itself; the view brings its own header with its actions.
 */
export function BranchViewFrame({
  children,
}: {
  children: (known: { branches: [Branch, ...Branch[]]; clinicZone: string }) => ReactNode;
}) {
  const { t } = useLingui();
  const branches = useBranches({ pageSize: ALL_BRANCHES });
  const clinic = useClinicProfile();

  function content() {
    const failed = branches.isError ? branches : clinic.isError ? clinic : undefined;
    if (failed && (!branches.data || !clinic.data)) {
      const error = asApiError(failed.error);
      return (
        <ErrorState
          message={messageForError(error)}
          requestId={error.requestId}
          onRetry={() => {
            void failed.refetch();
          }}
        />
      );
    }
    if (!branches.data || !clinic.data) return <LoadingState label={t`Loading appointments…`} />;
    if (branches.data.data.length === 0)
      return <EmptyState title={t`Add an active branch before booking appointments.`} />;
    return null;
  }

  const [first, ...rest] = branches.data?.data ?? [];
  if (first && clinic.data) {
    return (
      <PageLayout width="content">
        {children({ branches: [first, ...rest], clinicZone: clinic.data.timezone })}
      </PageLayout>
    );
  }
  return (
    <PageLayout width="content">
      <PageHeader title={t`Appointments`} />
      {content()}
    </PageLayout>
  );
}

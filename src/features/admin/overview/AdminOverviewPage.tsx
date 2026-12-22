import { useLingui } from '@lingui/react/macro';

import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { usePageTitle } from '@/lib/use-page-title.ts';

import {
  ClinicCounts,
  ClinicsPreview,
  NeedsAttention,
  PeopleCounts,
  SystemStatus,
} from './OverviewBlocks.tsx';
import { SampleActivity } from './SampleActivity.tsx';

/**
 * The platform admin's landing page: every clinic at a glance. It shows only what `/admin/*` returns
 * (no clinic data), and the activity block is labelled sample data (plans/04-platform-admin.md §5.0).
 */
export function AdminOverviewPage() {
  const { t } = useLingui();
  usePageTitle(t`Platform overview`);
  return (
    <PageLayout width="content">
      <PageHeader title={t`Platform overview`} lead={t`All clinics on DocTayo`} />
      <ClinicCounts />
      <PeopleCounts />
      <NeedsAttention />
      <ClinicsPreview />
      <SampleActivity />
      <SystemStatus />
    </PageLayout>
  );
}

import { createFileRoute, redirect } from '@tanstack/react-router';

import { readReportSearch } from '@/features/reports/report-search.ts';
import { ReportsPage, type ReportKind } from '@/features/reports/ReportsPage.tsx';

const KINDS: readonly ReportKind[] = ['appointments', 'consultations', 'patients'];
const isKind = (value: string): value is ReportKind => (KINDS as readonly string[]).includes(value);

export const Route = createFileRoute('/_app/_clinic/reports/$report')({
  validateSearch: readReportSearch,
  beforeLoad: ({ params, search }) => {
    if (!isKind(params.report)) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- how TanStack Router redirects
      throw redirect({
        to: '/reports/$report',
        params: { report: 'appointments' },
        search,
        replace: true,
      });
    }
  },
  component: function ClinicReports() {
    const { report } = Route.useParams();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    if (!isKind(report)) return null;
    return (
      <ReportsPage
        report={report}
        search={search}
        onSearchChange={(next) => {
          void navigate({ search: next });
        }}
      />
    );
  },
});

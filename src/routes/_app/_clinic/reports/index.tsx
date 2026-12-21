import { createFileRoute, redirect } from '@tanstack/react-router';

import { readReportSearch } from '@/features/reports/report-search.ts';

export const Route = createFileRoute('/_app/_clinic/reports/')({
  validateSearch: readReportSearch,
  beforeLoad: ({ search }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- how TanStack Router redirects
    throw redirect({
      to: '/reports/$report',
      params: { report: 'appointments' },
      search,
      replace: true,
    });
  },
});

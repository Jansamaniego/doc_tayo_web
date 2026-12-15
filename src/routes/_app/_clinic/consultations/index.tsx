import { createFileRoute } from '@tanstack/react-router';

import { ConsultationsPage } from '@/features/consultations/lists/ConsultationsPage.tsx';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUSES = ['finalized', 'voided'] as const;

// Every key is returned, as undefined when it is not usable: the router would otherwise pass the raw
// value on to the API.
export const Route = createFileRoute('/_app/_clinic/consultations/')({
  validateSearch: (search: Record<string, unknown>) => {
    const { practitioner, status } = search;
    const page = Number(search.page);
    return {
      status: STATUSES.find((value) => value === status),
      practitioner:
        typeof practitioner === 'string' && (practitioner === 'all' || UUID.test(practitioner))
          ? practitioner
          : undefined,
      page: Number.isInteger(page) && page > 1 ? page : undefined,
    };
  },
  component: function ConsultationList() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ConsultationsPage
        search={search}
        onSearchChange={({ status, practitioner, page }) => {
          void navigate({ search: { status, practitioner, page } });
        }}
      />
    );
  },
});

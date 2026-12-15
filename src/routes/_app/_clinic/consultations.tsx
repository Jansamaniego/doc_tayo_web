import { createFileRoute, Outlet } from '@tanstack/react-router';

import { RequirePermission } from '@/app/RequirePermission.tsx';

// Medical records: only clinical roles get past this (docs/consultations-integration.md).
export const Route = createFileRoute('/_app/_clinic/consultations')({
  component: function Consultations() {
    return (
      <RequirePermission permission="encounters.read">
        <Outlet />
      </RequirePermission>
    );
  },
});

import { createFileRoute, Outlet } from '@tanstack/react-router';

import { RequirePermission } from '@/app/RequirePermission.tsx';

export const Route = createFileRoute('/_app/_clinic/reports')({
  component: function Reports() {
    return (
      <RequirePermission permission="reports.read">
        <Outlet />
      </RequirePermission>
    );
  },
});

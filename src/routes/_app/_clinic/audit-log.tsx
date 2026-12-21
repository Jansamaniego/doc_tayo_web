import { createFileRoute } from '@tanstack/react-router';

import { RequirePermission } from '@/app/RequirePermission.tsx';
import { AuditLogPage } from '@/features/audit/AuditLogPage.tsx';

export const Route = createFileRoute('/_app/_clinic/audit-log')({
  component: function AuditLogRoute() {
    return (
      <RequirePermission permission="audit.read">
        <AuditLogPage />
      </RequirePermission>
    );
  },
});

import { createFileRoute } from '@tanstack/react-router';

import { RequirePermission } from '@/app/RequirePermission.tsx';
import { EditAppointmentPage } from '@/features/appointments/form/EditAppointmentPage.tsx';

export const Route = createFileRoute('/_app/_clinic/appointments/$appointmentId_/edit')({
  component: function Edit() {
    const { appointmentId } = Route.useParams();
    const navigate = Route.useNavigate();
    return (
      <RequirePermission permission="appointments.manage">
        <EditAppointmentPage
          key={appointmentId}
          appointmentId={appointmentId}
          onSaved={() => {
            void navigate({ to: '/appointments/$appointmentId', params: { appointmentId } });
          }}
        />
      </RequirePermission>
    );
  },
});

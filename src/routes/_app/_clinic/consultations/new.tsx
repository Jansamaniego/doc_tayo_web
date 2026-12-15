import { createFileRoute } from '@tanstack/react-router';

import { RequirePermission } from '@/app/RequirePermission.tsx';
import { StartConsultationPage } from '@/features/consultations/start/StartConsultationPage.tsx';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute('/_app/_clinic/consultations/new')({
  validateSearch: (search: Record<string, unknown>) => ({
    appointment:
      typeof search.appointment === 'string' && UUID.test(search.appointment)
        ? search.appointment
        : undefined,
  }),
  component: function StartConsultation() {
    const { appointment } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <RequirePermission permission="encounters.intake">
        <StartConsultationPage
          appointmentId={appointment}
          onOpen={(encounterId) => {
            // Back from the consultation goes to where the person came from, not to this page.
            void navigate({
              to: '/consultations/$encounterId',
              params: { encounterId },
              replace: true,
            });
          }}
        />
      </RequirePermission>
    );
  },
});

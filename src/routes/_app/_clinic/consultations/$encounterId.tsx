import { createFileRoute } from '@tanstack/react-router';

import { ConsultationPage } from '@/features/consultations/record/ConsultationPage.tsx';

export const Route = createFileRoute('/_app/_clinic/consultations/$encounterId')({
  component: function Consultation() {
    const { encounterId } = Route.useParams();
    return <ConsultationPage key={encounterId} encounterId={encounterId} />;
  },
});

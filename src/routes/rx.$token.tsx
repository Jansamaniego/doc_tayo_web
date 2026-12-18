import { createFileRoute } from '@tanstack/react-router';

import { SharedPrescriptionPage } from '@/features/prescription-public/SharedPrescriptionPage.tsx';

// Outside `_app`: no sign-in, no clinic, no app shell (plans/10-prescription-sharing.md, 10.21).
export const Route = createFileRoute('/rx/$token')({
  component: function SharedPrescription() {
    const { token } = Route.useParams();
    return <SharedPrescriptionPage token={token} />;
  },
});

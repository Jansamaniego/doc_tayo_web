import { createFileRoute } from '@tanstack/react-router';

import { PrescriptionPrintPage } from '@/features/prescriptions/print/PrescriptionPrintPage.tsx';

export const Route = createFileRoute('/_app/_clinic/consultations/$encounterId_/prescription')({
  component: function PrintPrescription() {
    const { encounterId } = Route.useParams();
    return <PrescriptionPrintPage key={encounterId} encounterId={encounterId} />;
  },
});

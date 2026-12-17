import { createFileRoute } from '@tanstack/react-router';

import { PrescriptionSettingsPage } from '@/features/prescriptions/settings/PrescriptionSettingsPage.tsx';

// The page decides who may open it (the doctor themselves, or someone who manages practitioners).
export const Route = createFileRoute('/_app/_clinic/practitioners/$profileId_/prescriptions')({
  component: function PrescriptionSettings() {
    const { profileId } = Route.useParams();
    // A new id is a new record: what was typed does not carry over.
    return <PrescriptionSettingsPage key={profileId} profileId={profileId} />;
  },
});

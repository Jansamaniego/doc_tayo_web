import { useLingui } from '@lingui/react/macro';

import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { usePractitioner } from '@/features/practitioners/api/practitioners.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

import { usePrescriptionTemplate } from './api/template.ts';

export type SigningProblemKind = 'prescriber-details' | 'signature';

/**
 * What stops a prescription from being signed and where it is fixed (P10-61). `refused` is the answer
 * of a sign that was tried ("Nothing was signed."); without it, it is a warning before trying.
 */
export function SigningProblem({
  kind,
  profileId,
  refused,
}: {
  kind: SigningProblemKind;
  profileId: string;
  refused: boolean;
}) {
  const { t } = useLingui();
  const session = useSession();
  const mayEditProfile =
    session.status === 'signed-in' && can(session.permissions, 'practitioners.manage');

  if (kind === 'prescriber-details') {
    return (
      <div className="flex flex-col gap-1">
        <p>
          {refused
            ? t`This prescription needs the PRC licence number on the practitioner profile. Nothing was signed.`
            : t`This prescription needs the PRC licence number on the practitioner profile.`}
        </p>
        {mayEditProfile ? (
          <AppLink
            href={`/practitioners/${profileId}/edit`}
            className="inline-flex min-h-target items-center self-start"
          >
            {t`Edit practitioner profile`}
          </AppLink>
        ) : (
          <p>{t`Ask a clinic admin to add it.`}</p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <p>
        {refused
          ? t`Store a signature, or choose to sign by hand in the prescription settings. Nothing was signed.`
          : t`Store a signature, or choose to sign by hand in the prescription settings.`}
      </p>
      <AppLink
        href={`/practitioners/${profileId}/prescriptions`}
        className="inline-flex min-h-target items-center self-start"
      >
        {t`Prescription settings`}
      </AppLink>
    </div>
  );
}

function Checked({ profileId }: { profileId: string }) {
  const template = usePrescriptionTemplate(profileId);
  const practitioner = usePractitioner(profileId);
  const needsSignature =
    template.data !== undefined &&
    template.data.embedSignature &&
    !template.data.hasActiveSignature;
  const needsPrc =
    practitioner.data !== undefined && (practitioner.data.prcLicenseNumber ?? '').trim() === '';
  if (!needsSignature && !needsPrc) return null;
  return (
    <Alert variant="warning">
      <div className="flex flex-col gap-3">
        {needsPrc && (
          <SigningProblem kind="prescriber-details" profileId={profileId} refused={false} />
        )}
        {needsSignature && (
          <SigningProblem kind="signature" profileId={profileId} refused={false} />
        )}
      </div>
    </Alert>
  );
}

/**
 * The warning above **Sign consultation** (P10-62): the doctor's template and profile are read (neither
 * is a logged read) and, if signing would be refused, the cause is shown before it is tried. Only for a
 * draft with a saved prescription. It is a hint: the button stays usable and the server decides, so a
 * failed read shows nothing.
 */
export function SigningReadiness({
  profileId,
  hasPrescription,
}: {
  profileId: string;
  hasPrescription: boolean;
}) {
  return hasPrescription ? <Checked profileId={profileId} /> : null;
}

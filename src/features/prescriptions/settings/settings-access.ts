import { can } from '@/lib/permissions.ts';

/**
 * Who may set up a doctor's prescription template (P10-55): the doctor themselves (their own profile,
 * and the permission to sign) or anyone who manages practitioners. The server enforces it too.
 */
export function maySetUpPrescriptions({
  permissions,
  ownProfileId,
  profileId,
}: {
  permissions: string[];
  ownProfileId: string | null;
  profileId: string;
}): boolean {
  if (can(permissions, 'practitioners.manage')) return true;
  return ownProfileId === profileId && can(permissions, 'encounters.sign');
}

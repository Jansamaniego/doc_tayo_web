import { useLingui } from '@lingui/react/macro';

import { useSession } from '@/api/session/session-store.ts';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

import { useEncounterList, type EncounterSummary } from '../api/encounters.ts';

/**
 * The consultation of one opened appointment (P10-20), not voided: one request for the page, never
 * one per row of a list. Not logged (no clinical text). Nothing is asked without `encounters.read`.
 */
export function useAppointmentConsultation(appointmentId: string): {
  /** False without `encounters.read`: the page shows no Consultation line. */
  readable: boolean;
  /** undefined while unknown. */
  consultation: EncounterSummary | null | undefined;
  failed: boolean;
} {
  const session = useSession();
  const readable = session.status === 'signed-in' && can(session.permissions, 'encounters.read');
  const list = useEncounterList({ appointmentId: readable ? appointmentId : undefined });
  const consultation = list.data
    ? (list.data.data.find((row) => row.status !== 'voided') ?? null)
    : undefined;
  return { readable, consultation, failed: list.isError && !list.data };
}

/** What the appointment page says about its consultation. */
export function AppointmentConsultation({
  consultation,
  failed,
}: {
  consultation: EncounterSummary | null | undefined;
  failed: boolean;
}) {
  const { t } = useLingui();
  if (failed) return t`Could not be loaded. Reload the page to try again.`;
  if (consultation === undefined) return t`Loading…`;
  if (consultation === null) return t`Not started`;
  return (
    <span className="flex flex-wrap items-center gap-3">
      <RecordStatus kind="consultation" status={consultation.status} />
      <AppButtonLink href={`/consultations/${consultation.id}`} variant="secondary">
        {t`Open consultation`}
      </AppButtonLink>
    </span>
  );
}

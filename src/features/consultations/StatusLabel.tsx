import { useLingui } from '@lingui/react/macro';

import { StatusPill, type Status } from '@/design-system/components/badge.tsx';
import { STATUS_TONES } from '@/design-system/patterns/status-tones.ts';

import type { Encounter } from './api/encounters.ts';

const STYLES: Record<Encounter['status'], Status> = STATUS_TONES.consultation;

/** A consultation's status as a word and an icon. */
export function StatusLabel({ status }: { status: Encounter['status'] }) {
  const { t } = useLingui();
  const words: Record<Encounter['status'], string> = {
    draft: t`In progress`,
    finalized: t`Signed`,
    voided: t`Voided`,
  };
  return <StatusPill status={STYLES[status]}>{words[status]}</StatusPill>;
}

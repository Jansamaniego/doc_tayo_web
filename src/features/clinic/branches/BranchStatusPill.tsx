import { useLingui } from '@lingui/react/macro';

import { StatusPill } from '@/design-system/components/badge.tsx';
import { STATUS_TONES } from '@/design-system/patterns/status-tones.ts';

/** Active or Inactive in words (the colour is a second cue, never the only one). */
export function BranchStatusPill({ isActive }: { isActive: boolean }) {
  const { t } = useLingui();
  return (
    <StatusPill status={STATUS_TONES.branch[isActive ? 'active' : 'inactive']}>
      {isActive ? t`Active` : t`Inactive`}
    </StatusPill>
  );
}

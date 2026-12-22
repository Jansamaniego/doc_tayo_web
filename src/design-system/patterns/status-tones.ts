import type { Status } from '../components/badge.tsx';

/**
 * The one map from a status to its pill tone (plans/17-ui-revamp.md §2.2). `RecordStatus` shows it;
 * features pass the API's own status type, so a status the API adds fails the build until it is mapped.
 * The same word keeps the same tone everywhere; red is only for what went wrong.
 */
export const STATUS_TONES = {
  appointment: {
    scheduled: 'info',
    checked_in: 'success',
    completed: 'neutral',
    cancelled: 'danger',
    no_show: 'warning',
  },
  consultation: { draft: 'info', finalized: 'success', voided: 'neutral' },
  member: { active: 'success', suspended: 'warning', removed: 'neutral', invited: 'info' },
  invitation: { pending: 'info', accepted: 'success', revoked: 'neutral', expired: 'warning' },
  branch: { active: 'success', inactive: 'neutral' },
  practitioner: { active: 'success', inactive: 'neutral' },
  service: { active: 'success', inactive: 'neutral' },
  patient: { active: 'success', archived: 'neutral' },
  clinic: { active: 'success', suspended: 'warning', deactivated: 'neutral' },
  user: { pending: 'info', active: 'success', deactivated: 'neutral' },
} as const satisfies Record<string, Record<string, Status>>;

import { useLingui } from '@lingui/react/macro';
import {
  Archive,
  Ban,
  Check,
  CheckCheck,
  Clock,
  Lock,
  Pencil,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { ComponentProps } from 'react';

import { StatusPill } from '../components/badge.tsx';
import { STATUS_TONES } from './status-tones.ts';

export type RecordKind = keyof typeof STATUS_TONES;

/** Statuses with an icon of their own; the rest show their tone's icon. */
const ICONS: Partial<Record<string, ComponentProps<typeof StatusPill>['icon']>> = {
  'appointment.scheduled': Clock,
  'appointment.checked_in': Check,
  'appointment.completed': CheckCheck,
  'appointment.cancelled': X,
  'appointment.no_show': TriangleAlert,
  'consultation.draft': Pencil,
  'consultation.finalized': Lock,
  'consultation.voided': Ban,
  'patient.archived': Archive,
};

/**
 * Any record's status as its word, icon and tone (plans/17-ui-revamp.md §2.2). `status` is typed by
 * the kind's slice of STATUS_TONES, and each feature passes the API's own status type: a status the
 * API adds fails the build here until it has a tone and a word.
 */
export function RecordStatus<Kind extends RecordKind>({
  kind,
  status,
}: {
  kind: Kind;
  status: keyof (typeof STATUS_TONES)[Kind];
}) {
  const { t } = useLingui();
  const words: { [K in RecordKind]: Record<keyof (typeof STATUS_TONES)[K], string> } = {
    appointment: {
      scheduled: t`Scheduled`,
      checked_in: t`Checked in`,
      completed: t`Completed`,
      cancelled: t`Cancelled`,
      no_show: t`No-show`,
    },
    consultation: { draft: t`In progress`, finalized: t`Signed`, voided: t`Voided` },
    member: {
      active: t`Active`,
      suspended: t`Suspended`,
      removed: t`Removed`,
      invited: t`Invited`,
    },
    invitation: {
      pending: t`Pending`,
      accepted: t`Accepted`,
      revoked: t`Revoked`,
      expired: t`Expired`,
    },
    branch: { active: t`Active`, inactive: t`Inactive` },
    practitioner: { active: t`Active`, inactive: t`Inactive` },
    service: { active: t`Active`, inactive: t`Inactive` },
    patient: { active: t`Active`, archived: t`Archived` },
    clinic: { active: t`Active`, suspended: t`Suspended`, deactivated: t`Deactivated` },
    user: { pending: t`Pending`, active: t`Active`, deactivated: t`Deactivated` },
  };
  const key = status as string;
  const tone = (STATUS_TONES[kind] as Record<string, ComponentProps<typeof StatusPill>['status']>)[
    key
  ];
  const word = (words[kind] as Record<string, string>)[key];
  if (tone === undefined || word === undefined) return null;
  const icon = ICONS[`${kind}.${key}`];
  return (
    <StatusPill status={tone} {...(icon && { icon })}>
      {word}
    </StatusPill>
  );
}

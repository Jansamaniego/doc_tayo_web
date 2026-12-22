import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { renderWithProviders } from '@/test/render.tsx';

import { RecordStatus, type RecordKind } from './record-status.tsx';
import { STATUS_TONES } from './status-tones.ts';

const TONE_CLASS = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
  neutral: 'text-ink-secondary',
} as const;

/** The words stay what each screen said before the merge; the icons follow §2.2. */
const CASES: [RecordKind, string, string, string][] = [
  ['appointment', 'scheduled', 'Scheduled', 'lucide-clock'],
  ['appointment', 'checked_in', 'Checked in', 'lucide-check'],
  ['appointment', 'completed', 'Completed', 'lucide-check-check'],
  ['appointment', 'cancelled', 'Cancelled', 'lucide-x'],
  ['appointment', 'no_show', 'No-show', 'lucide-triangle-alert'],
  ['consultation', 'draft', 'In progress', 'lucide-pencil'],
  ['consultation', 'finalized', 'Signed', 'lucide-lock'],
  ['consultation', 'voided', 'Voided', 'lucide-ban'],
  ['member', 'active', 'Active', 'lucide-circle-check'],
  ['member', 'suspended', 'Suspended', 'lucide-clock'],
  ['member', 'removed', 'Removed', 'lucide-circle'],
  ['member', 'invited', 'Invited', 'lucide-info'],
  ['invitation', 'pending', 'Pending', 'lucide-info'],
  ['invitation', 'accepted', 'Accepted', 'lucide-circle-check'],
  ['invitation', 'revoked', 'Revoked', 'lucide-circle'],
  ['invitation', 'expired', 'Expired', 'lucide-clock'],
  ['branch', 'active', 'Active', 'lucide-circle-check'],
  ['branch', 'inactive', 'Inactive', 'lucide-circle'],
  ['practitioner', 'active', 'Active', 'lucide-circle-check'],
  ['practitioner', 'inactive', 'Inactive', 'lucide-circle'],
  ['service', 'active', 'Active', 'lucide-circle-check'],
  ['service', 'inactive', 'Inactive', 'lucide-circle'],
  ['patient', 'active', 'Active', 'lucide-circle-check'],
  ['patient', 'archived', 'Archived', 'lucide-archive'],
  ['clinic', 'active', 'Active', 'lucide-circle-check'],
  ['clinic', 'suspended', 'Suspended', 'lucide-clock'],
  ['clinic', 'deactivated', 'Deactivated', 'lucide-circle'],
  ['user', 'pending', 'Pending', 'lucide-info'],
  ['user', 'active', 'Active', 'lucide-circle-check'],
  ['user', 'deactivated', 'Deactivated', 'lucide-circle'],
];

describe('RecordStatus: one pill for every status (plans/17-ui-revamp.md §2.2)', () => {
  it('covers every status in the map', () => {
    const mapped = Object.entries(STATUS_TONES).flatMap(([kind, statuses]) =>
      Object.keys(statuses).map((status) => `${kind}.${status}`),
    );
    expect(CASES.map(([kind, status]) => `${kind}.${status}`).sort()).toEqual(mapped.sort());
  });

  it.each(CASES)('shows %s %s as "%s" with its icon and tone', async (kind, status, word, icon) => {
    const { container } = renderWithProviders(
      <RecordStatus kind={kind} status={status as never} />,
    );
    const pill = screen.getByText(word).closest('span');
    const tone = (STATUS_TONES[kind] as Record<string, keyof typeof TONE_CLASS>)[status];
    if (!tone) throw new Error(`No tone for ${kind}.${status}`);
    expect(pill).toHaveClass(TONE_CLASS[tone], 'whitespace-nowrap');
    expect(container.querySelector(`svg.${icon}[aria-hidden="true"]`)).not.toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});

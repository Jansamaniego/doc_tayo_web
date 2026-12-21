import { Circle, CircleAlert, CircleCheck, Clock, Info } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

export type Status = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const STYLES: Record<Status, { box: string; Icon: PillIcon }> = {
  success: { box: 'border-success-border bg-success-bg text-success', Icon: CircleCheck },
  warning: { box: 'border-warning-border bg-warning-bg text-warning', Icon: Clock },
  danger: { box: 'border-danger-border bg-danger-bg text-danger', Icon: CircleAlert },
  info: { box: 'border-info-border bg-info-bg text-info', Icon: Info },
  neutral: { box: 'border-control bg-subtle text-ink-secondary', Icon: Circle },
};

type PillIcon = ComponentType<{ 'aria-hidden': 'true'; className?: string }>;

/** A status as an icon AND a word ("Checked in", "Cancelled"): never colour alone. */
export function StatusPill({
  status,
  icon,
  children,
}: {
  status: Status;
  /** A status's own icon (plans/17-ui-revamp.md §2.2); by default the tone's. */
  icon?: PillIcon;
  children: ReactNode;
}) {
  const { box, Icon: toneIcon } = STYLES[status];
  const Icon = icon ?? toneIcon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-small font-semibold',
        box,
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </span>
  );
}

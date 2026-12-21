import { useLingui } from '@lingui/react/macro';
import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';

import { Button } from '@/design-system/components/button.tsx';

export interface PageHeaderProps {
  /** The one level-1 heading of the page. */
  title: string;
  /** A link back to the list the page belongs to ("All patients"), above the title. */
  back?: ReactNode;
  /** One line under the title that says what the page is for. */
  lead?: ReactNode;
  /** Facts that identify the record (a patient number with Copy, an age), under the title. */
  details?: ReactNode;
  /** One primary action per screen. */
  primaryAction?: ReactNode;
  /** Everything else goes in a labelled "More actions" menu. */
  moreActions?: { label: string; onSelect: () => void }[];
}

/**
 * The top of every page: back link, title and the actions on the right of it from md; on a phone the
 * actions sit under the title (plans/17-ui-revamp.md R2).
 */
export function PageHeader({
  title,
  back,
  lead,
  details,
  primaryAction,
  moreActions,
}: PageHeaderProps) {
  const { t } = useLingui();
  const hasActions = primaryAction !== undefined || (moreActions?.length ?? 0) > 0;
  return (
    <div className="flex flex-col gap-3">
      {back && <div className="flex *:inline-flex *:min-h-target *:items-center">{back}</div>}
      <div
        data-page-header-row
        className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
      >
        <div className="flex min-w-0 flex-col gap-2">
          <h1>{title}</h1>
          {lead && <div className="text-body-lg text-ink-secondary">{lead}</div>}
          {details && <div className="flex flex-wrap items-center gap-3">{details}</div>}
        </div>
        {hasActions && (
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {moreActions && moreActions.length > 0 && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button variant="secondary" icon={<Ellipsis className="size-5" />}>
                    {t`More actions`}
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="z-50 min-w-56 rounded-lg border border-divider bg-surface p-2 shadow-2"
                  >
                    {moreActions.map((action) => (
                      <DropdownMenu.Item
                        key={action.label}
                        onSelect={action.onSelect}
                        className="flex min-h-target cursor-pointer items-center rounded-md px-3 data-[highlighted]:bg-selected"
                      >
                        {action.label}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}
            {primaryAction}
          </div>
        )}
      </div>
    </div>
  );
}

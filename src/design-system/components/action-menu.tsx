import { ChevronDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, type ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

import { Button } from './button.tsx';

export interface ActionMenuItem {
  key: string;
  label: string;
  onSelect: () => void;
  /** A destructive action (Cancel, Remove) shows in the danger colour. */
  tone?: 'danger' | undefined;
}

/**
 * The secondary actions of a page or a row behind one labelled button ("More"), so a row is not a
 * line of large buttons (plans/17-ui-revamp.md §2.4). Give the label hidden words naming the row.
 */
export function ActionMenu({
  label,
  items,
  loading = false,
}: {
  label: ReactNode;
  items: ActionMenuItem[];
  /** True while one of the actions runs. */
  loading?: boolean;
}) {
  // The chosen action runs after the menu has closed and given focus back to its button: a dialog
  // the action opens then keeps its own focus, and returns it to the button when it closes.
  const chosen = useRef<ActionMenuItem | undefined>(undefined);
  if (items.length === 0) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" loading={loading} icon={<ChevronDown className="size-5" />}>
          {label}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          onCloseAutoFocus={() => {
            const item = chosen.current;
            chosen.current = undefined;
            if (item) window.setTimeout(item.onSelect, 0);
          }}
          className="z-50 min-w-56 rounded-lg border border-divider bg-surface p-2 shadow-2"
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.key}
              onSelect={() => {
                chosen.current = item;
              }}
              className={cn(
                'flex min-h-target cursor-pointer items-center whitespace-nowrap rounded-md px-3 data-[highlighted]:bg-selected',
                item.tone === 'danger' && 'text-danger',
              )}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

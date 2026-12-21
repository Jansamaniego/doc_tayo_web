import { Tabs as RadixTabs } from 'radix-ui';
import type { ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

import type { RenderLinkProps } from './link.tsx';

// A tab row never wraps: on a phone it scrolls sideways (plans/17-ui-revamp.md R12).
const ROW = 'flex flex-nowrap gap-1 overflow-x-auto border-b-2 border-divider';
const TAB =
  '-mb-0.5 inline-flex min-h-target shrink-0 items-center whitespace-nowrap border-b-4 px-4 font-semibold no-underline hover:bg-hover';

export interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  /** Names the group of tabs for screen readers ("Schedule view"). */
  label: string;
  tabs: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
}

/** For sibling views of the same thing (Day / Week), never for steps. */
export function Tabs({ label, tabs, value, onValueChange }: TabsProps) {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} className="flex flex-col gap-4">
      <RadixTabs.List aria-label={label} className={ROW}>
        {tabs.map((tab) => (
          <RadixTabs.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(
              TAB,
              'border-transparent text-ink-secondary data-[state=active]:border-primary data-[state=active]:text-ink',
            )}
          >
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab) => (
        <RadixTabs.Content key={tab.value} value={tab.value}>
          {tab.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}

export interface LinkTabsProps {
  /** Names the navigation for screen readers ("Clinic sections"). */
  label: string;
  items: { id: string; label: string; href: string }[];
  current: string;
  /** Lets the app render the links through its router. */
  renderLink?: (props: RenderLinkProps) => ReactNode;
}

const plainLink = ({ href, className, children, current }: RenderLinkProps): ReactNode => (
  <a href={href} className={className} aria-current={current ? 'page' : undefined}>
    {children}
  </a>
);

/**
 * Sections that are pages of their own (Profile / Branches / Services): plain links, so Back, reload
 * and shared links work. Looks like Tabs.
 */
export function LinkTabs({ label, items, current, renderLink = plainLink }: LinkTabsProps) {
  return (
    <nav aria-label={label} className={ROW}>
      {items.map((item) => {
        const isCurrent = item.id === current;
        return (
          <span key={item.id} className="contents">
            {renderLink({
              href: item.href,
              current: isCurrent,
              className: cn(
                TAB,
                isCurrent ? 'border-primary text-ink' : 'border-transparent text-ink-secondary',
              ),
              children: item.label,
            })}
          </span>
        );
      })}
    </nav>
  );
}

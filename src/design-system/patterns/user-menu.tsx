import { useLingui } from '@lingui/react/macro';
import { Check, ChevronDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

import { cn } from '@/lib/cn.ts';

import { Avatar } from './avatar.tsx';

export interface UserMenuProps {
  name: string;
  /** Picks the avatar's tint, so it stays the same after a rename. */
  userId?: string;
  /** Leave out while there is no account page: the item is then not shown. */
  onAccount?: () => void;
  onSignOut: () => void;
  onSignOutEverywhere: () => void;
  /** The languages to choose from; leave out while there is only one. */
  language?: LanguageMenu;
}

export interface LanguageMenu {
  /** The group's name, written in every language offered (it is not translated). */
  label: string;
  value: string;
  /** Each language named in itself, with its `lang`. */
  options: { value: string; label: string; lang: string }[];
  onChange: (value: string) => void;
}

const ITEM =
  'flex min-h-target cursor-pointer items-center rounded-md px-3 data-[highlighted]:bg-selected';

/** The person's name (on a phone only for screen readers, and at the top of the menu) opens "My account" and the two ways to sign out. */
export function UserMenu({
  name,
  userId,
  onAccount,
  onSignOut,
  onSignOutEverywhere,
  language,
}: UserMenuProps) {
  const { t } = useLingui();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {/* One line at every width: a long name is cut short, the chevron never drops below it. */}
        <button
          type="button"
          className="inline-flex min-h-target min-w-0 flex-nowrap items-center gap-2 whitespace-nowrap rounded-md px-2 font-semibold text-link hover:bg-hover"
        >
          <Avatar name={name} {...(userId === undefined ? {} : { id: userId })} />
          <span className="sr-only min-w-0 max-w-40 truncate sm:not-sr-only md:max-w-64">
            {name}
          </span>
          <ChevronDown aria-hidden="true" className="size-5 shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-64 rounded-lg border border-divider bg-surface p-2 shadow-2"
        >
          {/* On a phone the button shows only the avatar: the name is said here. */}
          <DropdownMenu.Label className="px-3 py-2 font-bold">{name}</DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-divider" />
          {language && (
            <>
              <DropdownMenu.RadioGroup
                aria-label={language.label}
                value={language.value}
                onValueChange={language.onChange}
              >
                <DropdownMenu.Label aria-hidden="true" className="px-3 py-2 text-ink-muted">
                  {language.label}
                </DropdownMenu.Label>
                {language.options.map((option) => (
                  <DropdownMenu.RadioItem
                    key={option.value}
                    value={option.value}
                    lang={option.lang}
                    className={cn(ITEM, 'gap-2')}
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center">
                      <DropdownMenu.ItemIndicator>
                        <Check aria-hidden="true" className="size-5" />
                      </DropdownMenu.ItemIndicator>
                    </span>
                    {option.label}
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
              <DropdownMenu.Separator className="my-1 h-px bg-divider" />
            </>
          )}
          {onAccount && (
            <>
              <DropdownMenu.Item className={ITEM} onSelect={onAccount}>
                {t`My account`}
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-divider" />
            </>
          )}
          <DropdownMenu.Item className={ITEM} onSelect={onSignOut}>
            {t`Sign out`}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={onSignOutEverywhere}>
            {t`Sign out on all devices`}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

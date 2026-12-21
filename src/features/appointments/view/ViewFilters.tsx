import { useLingui } from '@lingui/react/macro';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/design-system/components/button.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { Tabs } from '@/design-system/components/tabs.tsx';
import type { Branch } from '@/features/clinic/api/branches.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { cn } from '@/lib/cn.ts';
import { writePreference } from '@/lib/preferences.ts';

import { DAY_TABS, type DayTab } from '../day/day-search.ts';
import type { ViewChoice } from './use-view-choice.ts';

/** Day or Week: two links that look like a switch, the current one marked (plans/17-ui-revamp.md §4). */
export function ViewSwitch({
  current,
  dayHref,
  weekHref,
}: {
  current: 'day' | 'week';
  dayHref: string;
  weekHref: string;
}) {
  const { t } = useLingui();
  const item = (isCurrent: boolean) =>
    cn(
      'inline-flex min-h-target items-center px-4 font-semibold no-underline',
      isCurrent ? 'bg-selected text-ink' : 'text-ink-secondary hover:bg-hover',
    );
  return (
    <nav
      aria-label={t`Calendar view`}
      className="flex self-end overflow-hidden rounded-md border-2 border-control"
    >
      <AppLink
        href={dayHref}
        aria-current={current === 'day' ? 'page' : undefined}
        className={item(current === 'day')}
      >
        {t`Day`}
      </AppLink>
      <AppLink
        href={weekHref}
        aria-current={current === 'week' ? 'page' : undefined}
        className={cn(item(current === 'week'), 'border-l-2 border-control')}
      >
        {t`Week`}
      </AppLink>
    </nav>
  );
}

/** Remembers the branch on this computer (a branch is not patient data). */
export function BranchPicker({
  branches,
  value,
  onChange,
}: {
  branches: Branch[];
  value: string;
  onChange: (branchId: string) => void;
}) {
  const { t } = useLingui();
  // A clinic with one branch has nothing to choose (P9-5).
  if (branches.length < 2) return null;
  return (
    <div className="md:w-80">
      <SelectField
        label={t`Branch`}
        value={value}
        options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        onChange={(branchId) => {
          writePreference('lastBranchId', branchId);
          onChange(branchId);
        }}
      />
    </div>
  );
}

/** "All practitioners" or one, and "My appointments" for a practitioner. */
export function PractitionerFilter({
  view: { mayReadDirectory, myMembershipId, practitioners },
  value,
  onChange,
}: {
  view: ViewChoice;
  value: string;
  /** '' for everyone. */
  onChange: (membershipId: string) => void;
}) {
  const { t } = useLingui();
  if (!mayReadDirectory) return null;
  const { choices, isLoaded } = practitioners;
  const unlisted = value !== '' && !choices.some((choice) => choice.value === value);
  const isMineShown = myMembershipId !== undefined && value === myMembershipId;
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="md:w-80">
        <SelectField
          label={t`Practitioner`}
          value={value}
          options={[
            { value: '', label: t`All practitioners` },
            ...choices,
            // The list is still filtered, so the control must not read "All practitioners".
            ...(unlisted
              ? [{ value, label: isLoaded ? t`Practitioner not in the list` : t`Loading…` }]
              : []),
          ]}
          onChange={onChange}
        />
      </div>
      {myMembershipId && (
        <Button
          variant="secondary"
          aria-pressed={isMineShown}
          icon={isMineShown ? <Check className="size-5" /> : undefined}
          onClick={() => {
            onChange(isMineShown ? '' : myMembershipId);
          }}
        >
          {t`My appointments`}
        </Button>
      )}
    </div>
  );
}

export function StatusTabs({
  view: { tab, tabLabels },
  onChange,
  children,
}: {
  view: ViewChoice;
  /** None for the first tab, Active. */
  onChange: (tab: DayTab | undefined) => void;
  /** The list, as filtered by the chosen tab. */
  children: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <Tabs
      label={t`Which appointments`}
      tabs={(['active', ...DAY_TABS] as const).map((value) => ({
        value,
        label: tabLabels[value],
        content: children,
      }))}
      value={tab}
      onValueChange={(value) => {
        onChange(DAY_TABS.find((item) => item === value));
      }}
    />
  );
}

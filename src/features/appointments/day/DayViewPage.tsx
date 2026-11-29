import { useLingui } from '@lingui/react/macro';

import type { Branch } from '@/features/clinic/api/branches.ts';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { BranchViewFrame } from '../view/BranchViewFrame.tsx';
import { useViewChoice } from '../view/use-view-choice.ts';
import { viewHref } from '../view/view-href.ts';
import { BranchPicker, PractitionerFilter, StatusTabs } from '../view/ViewFilters.tsx';
import type { DaySearch } from './day-search.ts';
import { DayList } from './DayList.tsx';
import { DayPickerBar } from './DayPickerBar.tsx';

interface DayProps {
  search: DaySearch;
  onSearchChange: (next: DaySearch) => void;
}

function Day({
  search,
  onSearchChange,
  branches,
  clinicZone,
}: DayProps & { branches: [Branch, ...Branch[]]; clinicZone: string }) {
  const { t } = useLingui();
  const view = useViewChoice({ search, branches, clinicZone });
  const { branch, timeZone, today } = view;
  const date = search.date ?? today;

  const change = (next: Partial<DaySearch>): void => {
    onSearchChange({ ...search, ...next });
  };
  const booking = `/appointments/new?branch=${branch.id}`;

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {can(view.permissions, 'appointments.manage') && (
          <>
            <AppButtonLink href={`${booking}&date=${date}`}>{t`Book an appointment`}</AppButtonLink>
            {/* A walk-in is here now: it takes no day. */}
            <AppButtonLink href={`${booking}&kind=walk_in`} variant="secondary">
              {t`Register a walk-in`}
            </AppButtonLink>
          </>
        )}
        <AppButtonLink
          href={viewHref('/appointments/week', {
            branch: branch.id,
            from: search.date,
            practitioner: search.practitioner,
            status: search.status,
          })}
          variant="secondary"
        >
          {t`Week view`}
        </AppButtonLink>
      </div>
      <BranchPicker
        branches={view.offered}
        value={branch.id}
        onChange={(branchId) => {
          change({ branch: branchId });
        }}
      />
      <h2 className="text-h3">
        {formatPlainDate({ date, style: 'weekday' })}
        {date === today && ` · ${t`Today`}`}
      </h2>
      {timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
      <DayPickerBar
        date={date}
        today={today}
        onChange={(next) => {
          change({ date: next === today ? undefined : next });
        }}
      />
      <PractitionerFilter
        view={view}
        value={search.practitioner ?? ''}
        onChange={(membershipId) => {
          change({ practitioner: membershipId || undefined });
        }}
      />
      <StatusTabs
        view={view}
        onChange={(status) => {
          change({ status });
        }}
      >
        <DayList
          // Another branch or day starts afresh: no question or notice carries over.
          key={`${branch.id}-${date}`}
          filters={{
            branchId: branch.id,
            date,
            practitionerMembershipId: search.practitioner,
            status: view.status,
          }}
          timeZone={timeZone}
          filterNames={view.filterNames}
          onShowAll={() => {
            change({ practitioner: undefined, status: 'all' });
          }}
        />
      </StatusTabs>
    </>
  );
}

/** One branch's day, for the front desk (plans/09-appointments.md, 9.1). */
export function DayViewPage(props: DayProps) {
  const { t } = useLingui();
  usePageTitle(t`Appointments`);
  return <BranchViewFrame>{(known) => <Day {...props} {...known} />}</BranchViewFrame>;
}

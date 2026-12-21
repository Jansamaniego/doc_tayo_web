import { useLingui } from '@lingui/react/macro';

import type { Branch } from '@/features/clinic/api/branches.ts';
import { FilterBar } from '@/design-system/patterns/filter-bar.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { AppButtonLink, useGoTo } from '@/lib/app-link.tsx';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { BranchViewFrame } from '../view/BranchViewFrame.tsx';
import { useViewChoice } from '../view/use-view-choice.ts';
import { viewHref } from '../view/view-href.ts';
import { BranchPicker, PractitionerFilter, StatusTabs, ViewSwitch } from '../view/ViewFilters.tsx';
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
  const goTo = useGoTo();
  const mayManage = can(view.permissions, 'appointments.manage');
  const { practitioner, status } = search;

  return (
    <>
      <PageHeader
        title={t`Appointments`}
        primaryAction={
          mayManage ? (
            <AppButtonLink href={`${booking}&date=${date}`}>{t`Book an appointment`}</AppButtonLink>
          ) : undefined
        }
        moreActions={
          mayManage
            ? [
                {
                  // A walk-in is here now: it takes no day.
                  label: t`Register a walk-in`,
                  onSelect: () => {
                    goTo(`${booking}&kind=walk_in`);
                  },
                },
              ]
            : []
        }
      />
      <FilterBar label={t`Choose what to show`}>
        <BranchPicker
          branches={view.offered}
          value={branch.id}
          onChange={(branchId) => {
            change({ branch: branchId });
          }}
        />
        <PractitionerFilter
          view={view}
          value={search.practitioner ?? ''}
          onChange={(membershipId) => {
            change({ practitioner: membershipId || undefined });
          }}
        />
        <DayPickerBar
          date={date}
          today={today}
          onChange={(next) => {
            change({ date: next === today ? undefined : next });
          }}
        />
        <ViewSwitch
          current="day"
          dayHref={viewHref('/appointments', {
            branch: branch.id,
            date: search.date,
            practitioner,
            status,
          })}
          weekHref={viewHref('/appointments/week', {
            branch: branch.id,
            from: search.date,
            practitioner,
            status,
          })}
        />
      </FilterBar>
      <div className="flex flex-col gap-2">
        <h2 className="text-h3">
          {formatPlainDate({ date, style: 'weekday' })}
          {date === today && ` · ${t`Today`}`}
        </h2>
        {timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
      </div>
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

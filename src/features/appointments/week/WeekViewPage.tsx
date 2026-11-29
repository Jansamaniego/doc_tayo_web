import { useLingui } from '@lingui/react/macro';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/design-system/components/button.tsx';
import type { Branch } from '@/features/clinic/api/branches.ts';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { addDays, startOfWeek } from '@/lib/datetime/plain-date.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { BranchViewFrame } from '../view/BranchViewFrame.tsx';
import { useViewChoice } from '../view/use-view-choice.ts';
import { viewHref } from '../view/view-href.ts';
import { BranchPicker, PractitionerFilter, StatusTabs } from '../view/ViewFilters.tsx';
import { weekRange } from './week-range.ts';
import type { WeekSearch } from './week-search.ts';
import { WeekDays } from './WeekDays.tsx';

interface WeekProps {
  search: WeekSearch;
  onSearchChange: (next: WeekSearch) => void;
}

function Week({
  search,
  onSearchChange,
  branches,
  clinicZone,
}: WeekProps & { branches: [Branch, ...Branch[]]; clinicZone: string }) {
  const { t } = useLingui();
  const view = useViewChoice({ search, branches, clinicZone });
  const { branch, timeZone, today } = view;
  const monday = startOfWeek(search.from ?? today);
  const range = weekRange(monday);
  const { practitioner, status } = search;

  const change = (next: Partial<WeekSearch>): void => {
    onSearchChange({ ...search, ...next });
  };
  const show = (week: string): void => {
    change({ from: week === startOfWeek(today) ? undefined : week });
  };

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <AppButtonLink
          href={viewHref('/appointments', { branch: branch.id, practitioner, status })}
          variant="secondary"
        >
          {t`Day view`}
        </AppButtonLink>
      </div>
      <BranchPicker
        branches={view.offered}
        value={branch.id}
        onChange={(branchId) => {
          change({ branch: branchId });
        }}
      />
      <h2 className="text-h3">{t`Week of ${range}`}</h2>
      {timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          icon={<ChevronLeft className="size-5" />}
          onClick={() => {
            show(addDays({ date: monday, days: -7 }));
          }}
        >
          {t`Previous week`}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            change({ from: undefined });
          }}
        >
          {t`This week`}
        </Button>
        <Button
          variant="secondary"
          icon={<ChevronRight className="size-5" />}
          onClick={() => {
            show(addDays({ date: monday, days: 7 }));
          }}
        >
          {t`Next week`}
        </Button>
      </div>
      <PractitionerFilter
        view={view}
        value={practitioner ?? ''}
        onChange={(membershipId) => {
          change({ practitioner: membershipId || undefined });
        }}
      />
      <StatusTabs
        view={view}
        onChange={(next) => {
          change({ status: next });
        }}
      >
        <WeekDays
          filters={{
            branchId: branch.id,
            from: monday,
            to: addDays({ date: monday, days: 6 }),
            practitionerMembershipId: practitioner,
            status: view.status,
          }}
          timeZone={timeZone}
          today={today}
          dayHref={(date) =>
            viewHref('/appointments', { branch: branch.id, date, practitioner, status })
          }
        />
      </StatusTabs>
    </>
  );
}

/** One branch's week, Monday to Sunday (plans/09-appointments.md, 9.5). */
export function WeekViewPage(props: WeekProps) {
  const { t } = useLingui();
  usePageTitle(t`Appointments by week`);
  return <BranchViewFrame>{(known) => <Week {...props} {...known} />}</BranchViewFrame>;
}

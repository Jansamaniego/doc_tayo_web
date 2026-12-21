import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { DateRangePicker } from '@/design-system/components/date-fields.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { FilterBar } from '@/design-system/patterns/filter-bar.tsx';
import { useBranches } from '@/features/clinic/api/branches.ts';
import { comparePlainDates } from '@/lib/datetime/plain-date.ts';

import { matchPreset, presetPeriod, PRESETS, type Period } from './period.ts';
import type { GroupBy, ReportSearch } from './report-search.ts';

const ALL_BRANCHES = 100;

function BranchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useLingui();
  const branches = useBranches({ status: 'all', pageSize: ALL_BRANCHES });
  return (
    <SelectField
      label={t`Branch`}
      value={value}
      onChange={onChange}
      emptyOption={t`All branches`}
      options={(branches.data?.data ?? []).map((branch) => ({
        value: branch.id,
        label: branch.name,
      }))}
    />
  );
}

/** Two dates typed by hand. Asks only once both are there and in order. */
function CustomRange({ period, onChange }: { period: Period; onChange: (period: Period) => void }) {
  const { t } = useLingui();
  const [draft, setDraft] = useState(period);
  const [seen, setSeen] = useState(period);
  // The address moved (Back, a link): the fields follow it.
  if (seen.from !== period.from || seen.to !== period.to) {
    setSeen(period);
    setDraft(period);
  }
  return (
    <DateRangePicker
      legend={t`Dates`}
      value={draft}
      onChange={(next) => {
        setDraft(next);
        if (next.from && next.to && comparePlainDates(next.to, next.from) >= 0) onChange(next);
      }}
    />
  );
}

export function ReportFilters({
  search,
  onSearchChange,
  period,
  today,
  groupBy,
  groupings,
  groupLabels,
  withBranch,
  needsCustom,
}: {
  search: ReportSearch;
  onSearchChange: (search: ReportSearch) => void;
  period: Period;
  today: string;
  groupBy: GroupBy;
  groupings: readonly GroupBy[];
  groupLabels: Record<GroupBy, string>;
  withBranch: boolean;
  /** The dates themselves are what is wrong: show them. */
  needsCustom: boolean;
}) {
  const { t } = useLingui();
  const [custom, setCustom] = useState(false);
  const matched = matchPreset({ period, today });
  const showCustom = custom || needsCustom || matched === undefined;
  const presetLabels = {
    thisMonth: t`This month`,
    last7: t`Last 7 days`,
    last30: t`Last 30 days`,
    lastMonth: t`Last month`,
    thisYear: t`This year`,
  };

  return (
    <FilterBar label={t`Report filters`}>
      <div className="w-full md:w-64">
        <SelectField
          label={t`Period`}
          value={showCustom ? 'custom' : matched}
          onChange={(value) => {
            const preset = PRESETS.find((name) => name === value);
            setCustom(!preset);
            if (preset) onSearchChange({ ...search, ...presetPeriod({ preset, today }) });
          }}
          options={[
            ...PRESETS.map((preset) => ({ value: preset, label: presetLabels[preset] })),
            { value: 'custom', label: t`Custom range` },
          ]}
        />
      </div>
      <div className="w-full md:w-64">
        <SelectField
          label={t`Group by`}
          value={groupBy}
          onChange={(value) => {
            onSearchChange({ ...search, groupBy: groupings.find((name) => name === value) });
          }}
          options={groupings.map((name) => ({ value: name, label: groupLabels[name] }))}
        />
      </div>
      {withBranch && (
        <div className="w-full md:w-64">
          <BranchField
            value={search.branchId ?? ''}
            onChange={(value) => {
              onSearchChange({ ...search, branchId: value || undefined });
            }}
          />
        </div>
      )}
      {showCustom && (
        // A row of its own, under the choices.
        <div className="basis-full">
          <CustomRange
            period={period}
            onChange={(next) => {
              onSearchChange({ ...search, ...next });
            }}
          />
        </div>
      )}
    </FilterBar>
  );
}

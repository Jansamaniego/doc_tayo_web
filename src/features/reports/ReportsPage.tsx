import { useLingui } from '@lingui/react/macro';
import { Download } from 'lucide-react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { cn } from '@/lib/cn.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { comparePlainDates, formatPlainDate, formatPlainMonth } from '@/lib/datetime/plain-date.ts';
import { saveBlob } from '@/lib/download.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import {
  useReport,
  type Measure,
  type Report,
  type ReportKind,
  type Values,
} from './api/reports.ts';
import { BarChart } from './BarChart.tsx';
import { toCsv } from './csv.ts';
import { fillGaps, presetPeriod, type Period } from './period.ts';
import { ReportFilters } from './ReportFilters.tsx';
import type { GroupBy, ReportSearch } from './report-search.ts';

export type { ReportKind };

interface Definition {
  groupings: readonly GroupBy[];
  columns: readonly Measure[];
  totals: readonly Measure[];
  charted: Measure;
}

const APPOINTMENT_MEASURES = [
  'total',
  'completed',
  'cancelled',
  'noShows',
  'walkIns',
  'noShowRate',
  'remindersSent',
] as const;
const CONSULTATION_MEASURES = [
  'started',
  'signed',
  'voided',
  'amended',
  'prescriptionsIssued',
] as const;

const REPORTS: Record<ReportKind, Definition> = {
  appointments: {
    groupings: ['day', 'month', 'practitioner', 'service', 'branch'],
    columns: APPOINTMENT_MEASURES,
    totals: APPOINTMENT_MEASURES,
    charted: 'total',
  },
  consultations: {
    groupings: ['day', 'month', 'practitioner', 'branch'],
    columns: CONSULTATION_MEASURES,
    totals: CONSULTATION_MEASURES,
    charted: 'started',
  },
  patients: {
    groupings: ['day', 'month'],
    columns: ['registered'],
    totals: ['registered', 'activeTotal'],
    charted: 'registered',
  },
};

const percent = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 1 });

function written({ measure, values }: { measure: Measure; values: Values }): string {
  const value = values[measure];
  if (value === null || value === undefined) return '—';
  return measure === 'noShowRate' ? percent.format(value) : String(value);
}

function useLabels() {
  const { t } = useLingui();
  const measures: Record<Measure, string> = {
    total: t`Total`,
    completed: t`Completed`,
    cancelled: t`Cancelled`,
    noShows: t`No-shows`,
    walkIns: t`Walk-ins`,
    noShowRate: t`No-show rate`,
    remindersSent: t`Reminders sent`,
    started: t`Started`,
    signed: t`Signed`,
    voided: t`Voided`,
    amended: t`Amended`,
    prescriptionsIssued: t`Prescriptions issued`,
    registered: t`Registered`,
    activeTotal: t`Active at the end of the period`,
  };
  const groups: Record<GroupBy, string> = {
    day: t`Day`,
    month: t`Month`,
    practitioner: t`Practitioner`,
    service: t`Service`,
    branch: t`Branch`,
  };
  const charts: Record<ReportKind, { day: string; month: string; named: string }> = {
    appointments: {
      day: t`Appointments per day`,
      month: t`Appointments per month`,
      named: t`Appointments`,
    },
    consultations: {
      day: t`Consultations started per day`,
      month: t`Consultations started per month`,
      named: t`Consultations started`,
    },
    patients: {
      day: t`Patients registered per day`,
      month: t`Patients registered per month`,
      named: t`Patients registered`,
    },
  };
  return { measures, groups, charts };
}

/** The three reports, as links: each has its own address. */
function ReportTabs({ current, search }: { current: ReportKind; search: ReportSearch }) {
  const { t } = useLingui();
  // The period and branch carry over; a grouping may not exist in the other report.
  const kept = new URLSearchParams(
    Object.entries({ from: search.from, to: search.to, branchId: search.branchId }).flatMap(
      ([name, value]) => (value ? [[name, value]] : []),
    ),
  ).toString();
  const tabs: { id: ReportKind; label: string }[] = [
    { id: 'appointments', label: t`Appointments` },
    { id: 'consultations', label: t`Consultations` },
    { id: 'patients', label: t`Patients` },
  ];
  return (
    <nav aria-label={t`Report types`} className="flex flex-wrap gap-1 border-b-2 border-divider">
      {tabs.map((tab) => (
        <AppLink
          key={tab.id}
          href={`/reports/${tab.id}${kept && `?${kept}`}`}
          aria-current={tab.id === current ? 'page' : undefined}
          className={cn(
            '-mb-0.5 inline-flex min-h-target items-center border-b-4 px-4 font-semibold no-underline hover:bg-hover',
            tab.id === current
              ? 'border-primary text-ink'
              : 'border-transparent text-ink-secondary',
          )}
        >
          {tab.label}
        </AppLink>
      ))}
    </nav>
  );
}

function Results({
  report,
  data,
  period,
  groupBy,
}: {
  report: ReportKind;
  data: Report;
  period: Period;
  groupBy: GroupBy;
}) {
  const { t } = useLingui();
  const { measures, groups, charts } = useLabels();
  const { columns, totals, charted } = REPORTS[report];
  const overTime = groupBy === 'day' || groupBy === 'month';
  const zeros: Values = Object.fromEntries(
    columns.map((measure) => [measure, measure === 'noShowRate' ? null : 0]),
  );
  const rows = fillGaps({
    rows: data.rows,
    groupBy,
    ...period,
    zero: (key) => ({ key, label: key, values: zeros }),
  });
  const name = ({ key, label }: { key: string | null; label: string }): string => {
    if (groupBy === 'day') return formatPlainDate({ date: label, style: 'medium' });
    if (groupBy === 'month') return formatPlainMonth(label);
    return groupBy === 'service' && key === null ? t`No service` : label;
  };

  function download(): void {
    const header = [groups[groupBy], ...columns.map((measure) => measures[measure])];
    const lines = rows.map((row) => [
      // Days and months stay as `2026-12-02`, which a spreadsheet reads as a date.
      overTime ? row.label : name(row),
      ...columns.map((measure) => {
        const value = row.values[measure];
        if (value === null || value === undefined) return '';
        return measure === 'noShowRate' ? percent.format(value) : value;
      }),
    ]);
    saveBlob({
      // The mark at the start tells spreadsheets the file is UTF-8.
      blob: new Blob([`\uFEFF${toCsv([header, ...lines])}`], { type: 'text/csv;charset=utf-8' }),
      fileName: `${report}-${period.from}-to-${period.to}.csv`,
    });
  }

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {totals.map((measure) => (
          <div
            key={measure}
            className="flex flex-col justify-between gap-1 rounded-lg border border-divider bg-surface p-4"
          >
            <dt className="text-ink-secondary">{measures[measure]}</dt>
            <dd className="text-h2 font-bold">{written({ measure, values: data.totals })}</dd>
          </div>
        ))}
      </dl>
      {report === 'consultations' && (
        <p className="text-ink-secondary">
          {t`Each number is counted on the day it happened, so they need not match each other.`}
        </p>
      )}
      {rows.length === 0 ? (
        <EmptyState title={t`Nothing in this period`} />
      ) : (
        <>
          <BarChart
            title={charts[report][groupBy === 'day' || groupBy === 'month' ? groupBy : 'named']}
            over={overTime ? 'time' : 'names'}
            bars={rows.map((row) => ({
              key: row.key ?? 'none',
              label: name(row),
              value: row.values[charted] ?? 0,
            }))}
          />
          <DataTable
            caption={charts[report][groupBy === 'day' || groupBy === 'month' ? groupBy : 'named']}
            layout="table"
            rows={rows}
            rowKey={(row) => row.key ?? 'none'}
            columns={[
              {
                id: 'group',
                header: groups[groupBy],
                cell: (row) => <span className="whitespace-nowrap">{name(row)}</span>,
              },
              ...columns.map((measure) => ({
                id: measure,
                header: measures[measure],
                cell: (row: (typeof rows)[number]) => written({ measure, values: row.values }),
              })),
            ]}
          />
          <div>
            <Button
              variant="secondary"
              icon={<Download aria-hidden="true" className="size-5" />}
              onClick={download}
            >
              {t`Download CSV`}
            </Button>
          </div>
        </>
      )}
    </>
  );
}

/** Waits for the clinic's time zone: "this month" is the clinic's month, not the computer's. */
function ClinicReport({
  report,
  search,
  onSearchChange,
  today,
}: {
  report: ReportKind;
  search: ReportSearch;
  onSearchChange: (search: ReportSearch) => void;
  today: string;
}) {
  const { t } = useLingui();
  const session = useSession();
  const { groups } = useLabels();
  const { groupings } = REPORTS[report];
  const maySeeBranches =
    session.status === 'signed-in' && can(session.permissions, 'branches.read');
  const period =
    search.from && search.to
      ? { from: search.from, to: search.to }
      : presetPeriod({ preset: 'thisMonth', today });
  const groupBy = groupings.find((name) => name === search.groupBy) ?? 'day';
  const reversed = comparePlainDates(period.to, period.from) < 0;
  const query = useReport({
    report,
    params: reversed
      ? undefined
      : {
          ...period,
          groupBy,
          branchId: report === 'patients' ? undefined : search.branchId,
        },
  });
  const error = query.isError ? asApiError(query.error) : undefined;
  const dateProblem =
    error?.details.some((detail) => detail.field === 'from' || detail.field === 'to') ?? false;

  return (
    <>
      <ReportFilters
        search={search}
        onSearchChange={onSearchChange}
        period={period}
        today={today}
        groupBy={groupBy}
        groupings={groupings}
        groupLabels={groups}
        withBranch={report !== 'patients' && maySeeBranches}
        needsCustom={reversed || dateProblem}
      />
      {reversed ? null : error ? (
        <ErrorState
          message={
            error.details.map((detail) => detail.message).join(' ') || messageForError(error)
          }
          requestId={error.requestId}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : query.data ? (
        <Results report={report} data={query.data} period={period} groupBy={groupBy} />
      ) : (
        <LoadingState label={t`Loading the report…`} />
      )}
    </>
  );
}

/** Counts for owners and clinic admins (`reports.read`): no patient names, so nothing is logged. */
export function ReportsPage({
  report,
  search,
  onSearchChange,
}: {
  report: ReportKind;
  search: ReportSearch;
  onSearchChange: (search: ReportSearch) => void;
}) {
  const { t } = useLingui();
  usePageTitle(t`Reports`);
  const clinic = useClinicProfile();

  return (
    <div className="flex flex-col gap-6">
      <h1>{t`Reports`}</h1>
      <ReportTabs current={report} search={search} />
      {clinic.data ? (
        <ClinicReport
          // Each report has its own filters on screen.
          key={report}
          report={report}
          search={search}
          onSearchChange={onSearchChange}
          today={todayInZone({ timeZone: clinic.data.timezone })}
        />
      ) : clinic.isError ? (
        <ErrorState
          message={messageForError(asApiError(clinic.error))}
          requestId={asApiError(clinic.error).requestId}
          onRetry={() => {
            void clinic.refetch();
          }}
        />
      ) : (
        <LoadingState label={t`Loading the report…`} />
      )}
    </div>
  );
}

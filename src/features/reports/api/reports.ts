import { useQuery } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

import type { Period } from '../period.ts';
import type { GroupBy } from '../report-search.ts';

export type ReportKind = 'appointments' | 'consultations' | 'patients';

export type Measure =
  | 'total'
  | 'completed'
  | 'cancelled'
  | 'noShows'
  | 'walkIns'
  | 'noShowRate'
  | 'remindersSent'
  | 'started'
  | 'signed'
  | 'voided'
  | 'amended'
  | 'prescriptionsIssued'
  | 'registered'
  | 'activeTotal';

/** `null` is "nothing to work it out from", never zero. */
export type Values = Partial<Record<Measure, number | null>>;

export interface ReportRow {
  key: string | null;
  label: string;
  values: Values;
}

export interface Report {
  rows: ReportRow[];
  totals: Values;
}

type AppointmentCounts = components['schemas']['AppointmentCountsResponse'];

const appointmentValues = (counts: AppointmentCounts): Values => ({
  total: counts.total,
  completed: counts.byStatus.completed,
  cancelled: counts.byStatus.cancelled,
  noShows: counts.byStatus.no_show,
  walkIns: counts.walkIns,
  noShowRate: counts.noShowRate,
  remindersSent: counts.remindersSent,
});

export interface ReportParams extends Period {
  groupBy: GroupBy;
  branchId: string | undefined;
}

async function fetchReport({
  report,
  params: { from, to, groupBy, branchId },
}: {
  report: ReportKind;
  params: ReportParams;
}): Promise<Report> {
  const client = getApiClient();
  const query = { from, to, ...(branchId && { branchId }) };
  const empty = () => networkError(new Error('Empty answer.'));
  if (report === 'appointments') {
    const { data } = await client.GET('/api/v1/reports/appointments', {
      params: { query: { ...query, groupBy } },
    });
    if (!data) throw empty();
    return {
      rows: data.data.rows.map((row) => ({
        key: row.key,
        label: row.label,
        values: appointmentValues(row),
      })),
      totals: appointmentValues(data.data.totals),
    };
  }
  if (report === 'consultations') {
    const { data } = await client.GET('/api/v1/reports/consultations', {
      // The page never offers a grouping a report does not have.
      params: { query: { ...query, groupBy: groupBy as Exclude<GroupBy, 'service'> } },
    });
    if (!data) throw empty();
    return {
      rows: data.data.rows.map(({ key, label, ...values }) => ({ key, label, values })),
      totals: data.data.totals,
    };
  }
  const { data } = await client.GET('/api/v1/reports/patients', {
    params: { query: { from, to, groupBy: groupBy as 'day' | 'month' } },
  });
  if (!data) throw empty();
  return {
    rows: data.data.rows.map(({ key, label, ...values }) => ({ key, label, values })),
    totals: data.data.totals,
  };
}

/** Counts only and not logged by the API, so it may be read again freely. */
export function useReport({
  report,
  params,
}: {
  report: ReportKind;
  /** Undefined while there is nothing sensible to ask. */
  params: ReportParams | undefined;
}) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'reports', report, params],
    enabled: tenantId !== null && params !== undefined,
    queryFn: () => {
      if (!params) throw new Error('No report to read.');
      return fetchReport({ report, params });
    },
  });
}

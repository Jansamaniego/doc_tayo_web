import { parsePlainDate } from '@/lib/datetime/plain-date.ts';

export const GROUPINGS = ['day', 'month', 'practitioner', 'service', 'branch'] as const;
export type GroupBy = (typeof GROUPINGS)[number];

/** A report's filters, as the address holds them: dates and ids only (OP-5). */
export interface ReportSearch {
  from: string | undefined;
  to: string | undefined;
  groupBy: GroupBy | undefined;
  branchId: string | undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Every key is returned, as undefined when it is not usable: the router would otherwise pass the raw
 * value on to the API.
 */
export function readReportSearch(search: Record<string, unknown>): ReportSearch {
  const date = (value: unknown): string | undefined =>
    typeof value === 'string' && parsePlainDate(value) ? value : undefined;
  const { branchId } = search;
  return {
    from: date(search.from),
    to: date(search.to),
    groupBy: GROUPINGS.find((grouping) => grouping === search.groupBy),
    branchId: typeof branchId === 'string' && UUID.test(branchId) ? branchId : undefined,
  };
}

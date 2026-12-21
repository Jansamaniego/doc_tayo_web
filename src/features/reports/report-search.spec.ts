import { describe, expect, it } from 'vitest';

import { readReportSearch } from './report-search.ts';

const BRANCH = 'a0000000-0000-4000-8000-000000000001';

describe('readReportSearch', () => {
  it('keeps dates, a grouping and a branch id', () => {
    const search = { from: '2026-12-01', to: '2026-12-02', groupBy: 'month', branchId: BRANCH };
    expect(readReportSearch(search)).toEqual(search);
  });

  it('drops anything else, so it never reaches the API', () => {
    expect(
      readReportSearch({ from: '2026-13-01', to: 'x', groupBy: 'patient', branchId: 'Main' }),
    ).toEqual({ from: undefined, to: undefined, groupBy: undefined, branchId: undefined });
  });
});

// Read by the route before the page is loaded, so it must stay free of heavy imports.
import type { DayTab } from '../day/day-search.ts';

/** What the address keeps. Nothing typed is in it. */
export interface WeekSearch {
  branch?: string | undefined;
  /** Any day of the week shown (`YYYY-MM-DD`); none for this week, which the view then follows. */
  from?: string | undefined;
  practitioner?: string | undefined;
  status?: DayTab | undefined;
}

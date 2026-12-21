import type { ReactNode } from 'react';

/**
 * Filters in one row that wraps, lined up at their tops, so a hint or a count under one field never
 * pushes its neighbour's label down. The result count goes under the whole bar (plans/17-ui-revamp.md R5).
 */
export function FilterBar({
  label,
  summary,
  children,
}: {
  /** Names the group for screen readers ("Filter staff"). */
  label: string;
  summary?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      <div data-filter-row className="flex flex-wrap items-start gap-4">
        {children}
      </div>
      {summary !== undefined && (
        <p aria-live="polite" className="text-ink-secondary">
          {summary}
        </p>
      )}
    </div>
  );
}

/** One printed page: which medicines (by index) it has, and whether the notes are on it. */
export interface PageSplit {
  items: number[];
  notes: boolean;
}

/** Part of every page is left empty, so a small difference between measuring and printing never adds a page. */
export const SAFETY_MARGIN = 0.03;

/**
 * Splits a prescription over pages from heights measured in the browser (PP-5). A medicine is never
 * split between two pages; one taller than a page has a page to itself. The notes go on the last page,
 * on a page of their own when they do not fit after the last medicine. `capacity` is the room a page has
 * for medicines and notes. With no layout (`capacity` of 0 or less, as in a test without a browser) it
 * is one page.
 */
export function paginate({
  capacity,
  itemHeights,
  notesHeight,
}: {
  capacity: number;
  itemHeights: number[];
  notesHeight: number | null;
}): PageSplit[] {
  const all = itemHeights.map((_, index) => index);
  if (capacity <= 0) return [{ items: all, notes: notesHeight !== null }];

  const room = capacity * (1 - SAFETY_MARGIN);
  const pages: PageSplit[] = [];
  let current: number[] = [];
  let used = 0;
  itemHeights.forEach((height, index) => {
    if (current.length > 0 && used + height > room) {
      pages.push({ items: current, notes: false });
      current = [];
      used = 0;
    }
    current.push(index);
    used += height;
  });

  if (notesHeight === null) {
    pages.push({ items: current, notes: false });
  } else if (current.length === 0 || used + notesHeight <= room) {
    pages.push({ items: current, notes: true });
  } else {
    pages.push({ items: current, notes: false }, { items: [], notes: true });
  }
  return pages;
}

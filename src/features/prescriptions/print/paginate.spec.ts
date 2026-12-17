import { describe, expect, it } from 'vitest';

import { paginate, SAFETY_MARGIN } from './paginate.ts';

describe('paginate: which medicines go on which page (PP-5, PP-6)', () => {
  it('keeps everything on one page when it fits', () => {
    expect(paginate({ capacity: 100, itemHeights: [30, 30, 30], notesHeight: null })).toEqual([
      { items: [0, 1, 2], notes: false },
    ]);
  });

  it('puts the notes on the last page when there are some', () => {
    expect(paginate({ capacity: 100, itemHeights: [30, 30], notesHeight: 20 })).toEqual([
      { items: [0, 1], notes: true },
    ]);
  });

  it('keeps a 3 % margin: what fits only by that margin goes to the next page', () => {
    expect(SAFETY_MARGIN).toBe(0.03);
    // 97 is the most that may be used of 100.
    expect(paginate({ capacity: 100, itemHeights: [48, 48], notesHeight: null })).toHaveLength(1);
    expect(paginate({ capacity: 100, itemHeights: [49, 49], notesHeight: null })).toEqual([
      { items: [0], notes: false },
      { items: [1], notes: false },
    ]);
  });

  it('starts a new page between two medicines, never inside one', () => {
    expect(
      paginate({ capacity: 100, itemHeights: [40, 40, 40, 40, 40], notesHeight: null }),
    ).toEqual([
      { items: [0, 1], notes: false },
      { items: [2, 3], notes: false },
      { items: [4], notes: false },
    ]);
  });

  it('keeps the order of the medicines across pages', () => {
    const pages = paginate({
      capacity: 100,
      itemHeights: Array(30).fill(20) as number[],
      notesHeight: null,
    });
    expect(pages.flatMap((page) => page.items)).toEqual(Array.from({ length: 30 }, (_, i) => i));
    expect(pages).toHaveLength(8);
  });

  it('puts the notes on the last page only', () => {
    const pages = paginate({ capacity: 100, itemHeights: [60, 60, 60], notesHeight: 10 });
    expect(pages.map((page) => page.notes)).toEqual([false, false, true]);
  });

  it('moves the notes to a page of their own when they do not fit after the last medicine', () => {
    expect(paginate({ capacity: 100, itemHeights: [60, 30], notesHeight: 20 })).toEqual([
      { items: [0, 1], notes: false },
      { items: [], notes: true },
    ]);
  });

  it('gives a medicine taller than a whole page a page of its own, and drops nothing', () => {
    expect(paginate({ capacity: 100, itemHeights: [20, 250, 20], notesHeight: null })).toEqual([
      { items: [0], notes: false },
      { items: [1], notes: false },
      { items: [2], notes: false },
    ]);
  });

  it('has one page with only notes when there are no medicines, and an empty page when nothing', () => {
    expect(paginate({ capacity: 100, itemHeights: [], notesHeight: 10 })).toEqual([
      { items: [], notes: true },
    ]);
    expect(paginate({ capacity: 100, itemHeights: [], notesHeight: null })).toEqual([
      { items: [], notes: false },
    ]);
  });

  it('keeps everything on one page when nothing could be measured (no layout)', () => {
    expect(paginate({ capacity: 0, itemHeights: [0, 0, 0], notesHeight: 0 })).toEqual([
      { items: [0, 1, 2], notes: true },
    ]);
    expect(paginate({ capacity: -5, itemHeights: [10], notesHeight: null })).toEqual([
      { items: [0], notes: false },
    ]);
  });

  it('handles the most a prescription can have (30 medicines)', () => {
    const pages = paginate({
      capacity: 300,
      itemHeights: Array(30).fill(45) as number[],
      notesHeight: 40,
    });
    expect(pages.flatMap((page) => page.items)).toEqual(Array.from({ length: 30 }, (_, i) => i));
    expect(pages.at(-1)?.notes).toBe(true);
    expect(pages.filter((page) => page.notes)).toHaveLength(1);
  });
});

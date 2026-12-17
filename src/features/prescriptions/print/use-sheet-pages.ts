import { createElement, useLayoutEffect, useState, type ReactNode } from 'react';

import type { PrescriptionPrint } from '../api/print.ts';
import { paginate, type PageSplit } from './paginate.ts';
import { SheetPage } from './SheetPage.tsx';

/** What the print page learns from the browser: the pages, or `null` until they are measured. */
export interface SheetPages {
  pages: PageSplit[] | null;
  /** Render this next to the sheet: it is the hidden page the measuring is done on. */
  measurer: ReactNode;
}

const sameSplit = (a: PageSplit[] | null, b: PageSplit[]) =>
  JSON.stringify(a) === JSON.stringify(b);

function heightOf(element: Element | null | undefined) {
  return element instanceof HTMLElement ? element.offsetHeight : 0;
}

/** The room a page has for medicines and notes: its body, less everything else in it. */
function capacityOf(sheet: Element, gap: number) {
  const body = sheet.querySelector('[data-sheet-content]')?.parentElement;
  const content = sheet.querySelector('[data-sheet-content]');
  if (!(body instanceof HTMLElement) || !(content instanceof HTMLElement)) return 0;
  const list = content.querySelector('ol');
  const notes = content.querySelector('[data-sheet-notes]');
  const others = heightOf(content) - heightOf(list) - (notes ? heightOf(notes) + gap : 0);
  return body.clientHeight - others + gap;
}

function measure(root: HTMLElement): { pages: PageSplit[]; hasLayout: boolean } {
  const single = root.querySelector('[data-measure="single"]');
  const several = root.querySelector('[data-measure="several"]');
  const content = single?.querySelector('[data-sheet-content]');
  if (!single || !several || !content)
    return { pages: [{ items: [], notes: true }], hasLayout: false };

  const list = content.querySelector('ol');
  const gap = list ? parseFloat(getComputedStyle(list).rowGap) || 0 : 0;
  const itemHeights = [...(list?.children ?? [])].map((li) => heightOf(li) + gap);
  const notes = content.querySelector('[data-sheet-notes]');
  const notesHeight = notes ? heightOf(notes) + gap : null;

  const capacity = capacityOf(single, gap);
  const onOnePage = paginate({ capacity, itemHeights, notesHeight });
  if (onOnePage.length === 1) return { pages: onOnePage, hasLayout: capacity > 0 };
  // With more than one page each also has a page number and "continued": less room.
  return {
    pages: paginate({ capacity: capacityOf(several, gap), itemHeights, notesHeight }),
    hasLayout: true,
  };
}

/**
 * Measures the prescription on hidden pages of the paper's real size, with the real fonts, and says
 * which medicines go on which page (PP-5). Nothing is measured without a layout (a test in jsdom): the
 * prescription is then one page.
 */
export function useSheetPages(document: PrescriptionPrint): SheetPages {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [pages, setPages] = useState<PageSplit[] | null>(null);
  // Without a layout there is nothing to measure on, so the hidden pages are not kept.
  const [hasLayout, setHasLayout] = useState(true);

  useLayoutEffect(() => {
    let current = true;
    const run = () => {
      if (!current || !root) return;
      const next = measure(root);
      setHasLayout(next.hasLayout);
      setPages((previous) => (sameSplit(previous, next.pages) ? previous : next.pages));
    };
    run();
    // Text measured in a fallback font would be split wrongly: measure again when the fonts are ready.
    const fonts = globalThis.document.fonts as FontFaceSet | undefined;
    void fonts?.ready.then(run);
    return () => {
      current = false;
    };
  }, [document, root]);

  const everything = {
    document,
    items: document.items,
    firstNumber: 1,
    notes: true,
  };
  const measurer = !hasLayout
    ? null
    : createElement(
        'div',
        {
          ref: setRoot,
          'aria-hidden': true,
          className: 'invisible fixed -left-[9999px] top-0 print:hidden',
        },
        createElement(
          'div',
          { 'data-measure': 'single' },
          createElement(SheetPage, { ...everything, page: null, continued: false }),
        ),
        createElement(
          'div',
          { 'data-measure': 'several' },
          createElement(SheetPage, {
            ...everything,
            page: { number: 1, count: 2 },
            continued: true,
          }),
        ),
      );
  return { pages, measurer };
}

import { useLingui } from '@lingui/react/macro';

import type { PrescriptionPrint } from '../api/print.ts';
import type { PageSplit } from './paginate.ts';
import { SheetPage } from './SheetPage.tsx';
import { useSheetPages } from './use-sheet-pages.ts';

/**
 * The pages of a prescription as they were split (PP-6), each a whole sheet at the paper's real size. On
 * screen they scroll sideways when the window is narrower than the paper; on paper only the pages print.
 */
export function PrescriptionPages({
  document,
  pages,
}: {
  document: PrescriptionPrint;
  pages: PageSplit[];
}) {
  const { t } = useLingui();
  return (
    <section
      aria-label={t`Prescription sheet`}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll area must take focus to scroll by keyboard
      tabIndex={0}
      className="flex max-w-full flex-col items-start gap-6 overflow-x-auto p-1 print:block print:overflow-visible print:p-0"
    >
      {pages.map((page, index) => (
        <SheetPage
          // The pages are fixed once measured, so their place is their identity.
          key={index}
          document={document}
          items={page.items.map((position) => document.items[position]).filter((item) => !!item)}
          firstNumber={(page.items[0] ?? 0) + 1}
          notes={page.notes}
          page={pages.length > 1 ? { number: index + 1, count: pages.length } : null}
          continued={index < pages.length - 1}
        />
      ))}
    </section>
  );
}

/** The prescription measured in the browser and split over as many pages as it needs. */
export function PrescriptionSheet({ document }: { document: PrescriptionPrint }) {
  const { pages, measurer } = useSheetPages(document);
  return (
    <>
      <PrescriptionPages
        document={document}
        pages={pages ?? [{ items: document.items.map((_, index) => index), notes: true }]}
      />
      {measurer}
    </>
  );
}

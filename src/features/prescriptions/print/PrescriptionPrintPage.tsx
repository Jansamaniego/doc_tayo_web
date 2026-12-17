import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { usePrescriptionPrint, type PrescriptionPrint } from '../api/print.ts';
import { PrescriptionPages } from './PrescriptionSheet.tsx';
import { useSheetPages } from './use-sheet-pages.ts';

function BackToConsultation({ encounterId }: { encounterId: string }) {
  const { t } = useLingui();
  return (
    <AppButtonLink href={`/consultations/${encounterId}`} variant="secondary">
      {t`Back to the consultation`}
    </AppButtonLink>
  );
}

/** Which paper to put in the printer and how many pages it prints on, in case the browser ignores the page size. */
function PaperLine({
  paperSize,
  pageCount,
}: {
  paperSize: PrescriptionPrint['paperSize'];
  pageCount: number;
}) {
  const { t } = useLingui();
  const paper = {
    half_letter: t`half letter paper (5.5 × 8.5 in)`,
    a5: t`A5 paper`,
    letter: t`letter paper (8.5 × 11 in)`,
    a4: t`A4 paper`,
  }[paperSize];
  const pages = plural(pageCount, { one: '# page', other: '# pages' });
  return <p>{t`Prints on ${pages} of ${paper}.`}</p>;
}

/** The page a prescription is shown on, with the pages it was measured to need. */
function PrintView({
  document,
  encounterId,
}: {
  document: PrescriptionPrint;
  encounterId: string;
}) {
  const { t } = useLingui();
  const { pages, measurer } = useSheetPages(document);
  // Until it is measured, everything on one page.
  const oneForNow = [{ items: document.items.map((_, index) => index), notes: true }];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-reading flex-col gap-4 print:hidden">
        <h1>{t`Prescription`}</h1>
        <PaperLine paperSize={document.paperSize} pageCount={pages?.length ?? 1} />
        {document.isDraft && (
          <p>
            {t`This is a preview of the saved prescription. It prints marked as not valid until the consultation is signed.`}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              window.print();
            }}
          >
            {t`Print`}
          </Button>
          <BackToConsultation encounterId={encounterId} />
        </div>
      </div>
      <PrescriptionPages document={document} pages={pages ?? oneForNow} />
      {measurer}
    </div>
  );
}

/**
 * The prescription of one consultation, ready to print (P10-52). Opening it is one logged read: the
 * person asked for it by pressing **Print prescription**, so it is made once, not again on focus,
 * and nothing of it is kept after the page is left. On paper only the sheet prints.
 */
export function PrescriptionPrintPage({ encounterId }: { encounterId: string }) {
  const { t } = useLingui();
  // Never a patient's name (Q25).
  usePageTitle(t`Prescription`);
  const print = usePrescriptionPrint(encounterId);

  if (print.isPending) return <LoadingState label={t`Loading the prescription…`} />;
  if (!print.data) {
    const error = asApiError(print.error);
    const words =
      error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED'
        ? t`There is no prescription to print.`
        : error.code === 'CONFLICT'
          ? t`This consultation was voided, so its prescription cannot be printed.`
          : undefined;
    if (words) {
      return (
        <div className="flex max-w-reading flex-col gap-4">
          <h1>{t`Prescription`}</h1>
          <p>{words}</p>
          <div>
            <BackToConsultation encounterId={encounterId} />
          </div>
        </div>
      );
    }
    // A 500 can mean the read could not be logged: it is tried again only when asked (P10-2).
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void print.refetch();
        }}
      />
    );
  }

  return <PrintView document={print.data} encounterId={encounterId} />;
}

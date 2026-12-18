import { cn } from '@/lib/cn.ts';
import { useLingui } from '@lingui/react/macro';
import { plural } from '@lingui/core/macro';

import { PrintPage } from '@/design-system/patterns/print-page.tsx';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';

import type { PrescriptionPrint } from '../api/print.ts';
import { VerificationQr } from './VerificationQr.tsx';

export const PAPER = {
  half_letter: 'half-letter',
  a5: 'a5',
  letter: 'letter',
  a4: 'a4',
} as const;

export interface SheetPageProps {
  document: PrescriptionPrint;
  /** The medicines on this page, and the position of the first one in the whole prescription. */
  items: PrescriptionPrint['items'];
  firstNumber: number;
  notes: boolean;
  /** Set only when the prescription has more than one page. */
  page: { number: number; count: number } | null;
  continued: boolean;
}

/** The Rx sign, drawn: a font may not have the glyph, and a printout must not depend on one. */
function RxSign() {
  const { t } = useLingui();
  return (
    <svg
      role="img"
      aria-label={t`Rx`}
      viewBox="0 0 48 40"
      width="24"
      height="20"
      className="text-ink"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 36V4h12a9 9 0 0 1 0 18H6M16 22l12 14M30 14l14 22M44 14 30 36" />
    </svg>
  );
}

function Lines({ lines }: { lines: (string | null)[] }) {
  return (
    <>
      {lines
        .filter((line) => line !== null)
        .map((line) => (
          <p key={line} className="break-words">
            {line}
          </p>
        ))}
    </>
  );
}

/** A piece longer than this may wrap inside, so an odd line can never run off the page. */
const LONGEST_PIECE = 24;

/**
 * A line printed in pieces that do not wrap, so it breaks only between them; the text is unchanged.
 * `balanced` evens out the lines (a short last line looks like a mistake on a letterhead).
 */
function PiecedLine({ pieces, balanced = false }: { pieces: string[]; balanced?: boolean }) {
  return (
    <p className={cn('break-words', balanced && 'text-balance')}>
      {pieces.map((piece, index) => (
        <span key={index}>
          {index > 0 && ' '}
          <span className={piece.length <= LONGEST_PIECE ? 'whitespace-nowrap' : undefined}>
            {piece}
          </span>
        </span>
      ))}
    </p>
  );
}

/**
 * A line of opening hours, as the API words it ("Mon–Fri 9:00 AM–12:00 PM, 1:00 PM–5:00 PM"). The browser
 * would break it anywhere, even inside "12:00 PM" or after a dash, so it is cut before each number: each
 * day range and each time range stays whole.
 */
function HoursLine({ line }: { line: string }) {
  if (!/\d/.test(line)) return <p className="break-words">{line}</p>;
  return <PiecedLine pieces={line.split(/\s+(?=\d)/)} />;
}

/** An address breaks only after a comma ("377 Milaflor Road, Subd.," / "Balagtas, Bulacan 3016"). */
function AddressLine({ line }: { line: string }) {
  return <PiecedLine pieces={line.split(/(?<=,)\s+/)} balanced />;
}

/**
 * One page of the printed prescription (P10-53, PP-4, PP-6): the doctor and the clinic side by side, the
 * patient on two lines, the medicines in short lines, and a footer with the signature. A line the answer
 * has as `null` is left out. A draft or a specimen says so at the top, across the page and at the foot,
 * and never shows a number, so it cannot pass for a real prescription. The date is a calendar day, never
 * moved by the computer's time zone.
 */
export function SheetPage({
  document,
  items,
  firstNumber,
  notes,
  page,
  continued,
}: SheetPageProps) {
  const { t } = useLingui();
  const { header, patient, footer } = document;
  // A document without a number that no one calls a draft is marked as one too: when in doubt it is
  // never shown as valid.
  const notIssued = document.isSpecimen || document.isDraft || document.prescriptionNumber === null;
  const mark = document.isSpecimen
    ? t`SPECIMEN – not a valid prescription`
    : notIssued
      ? t`DRAFT – not a valid prescription`
      : null;
  const sex = { female: t`Female`, male: t`Male`, unknown: t`Not recorded` }[patient.sex];
  const age = patient.ageYears;
  const signer = footer.prescriberName;
  const prc = footer.prcLicenseNumber;
  const ptr = footer.ptrNumber;
  const who = [
    age !== null ? plural(age, { one: '# year', other: '# years' }) : null,
    sex,
    patient.address,
  ]
    .filter((part) => part !== null)
    .join(' · ');
  // Never on a draft or a specimen, whatever the answer says.
  const link = notIssued ? null : document.verificationUrl;
  const pageLabel = page ? t`Page ${page.number} of ${page.count}` : undefined;

  return (
    <PrintPage
      paper={PAPER[document.paperSize]}
      label={pageLabel}
      header={
        <div className="flex flex-col gap-1 border-b border-divider pb-1.5 text-print-small">
          {mark && <p className="font-bold text-danger">{mark}</p>}
          <div data-band className="flex justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="break-words text-print-title">{header.prescriberName}</p>
              <Lines lines={[header.specialization, ...header.headerLines]} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col text-right">
              <p className="break-words text-print-title">
                <span>{header.clinicName}</span>
                <span className="font-normal">
                  {/* The line may break before the dot, never between the dot and the name. */}{' '}
                  <span aria-hidden="true">{'·\u00A0'}</span>
                  {header.branchName}
                </span>
              </p>
              {header.branchAddress !== null && <AddressLine line={header.branchAddress} />}
              {header.contactPhone !== null && (
                <p className="whitespace-nowrap">{header.contactPhone}</p>
              )}
              <Lines lines={[header.contactEmail]} />
              {header.clinicHoursLines.map((line) => (
                <HoursLine key={line} line={line} />
              ))}
            </div>
          </div>
        </div>
      }
      footer={
        <div className="flex items-end justify-between gap-4 border-t border-divider pt-1.5 text-print-small">
          {link !== null && <VerificationQr url={link} />}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {footer.footerNote !== null && <p className="break-words">{footer.footerNote}</p>}
            {page && <p>{pageLabel}</p>}
            {mark && <p className="font-bold text-danger">{mark}</p>}
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-end text-right">
            {footer.signatureLine === 'embedded' && footer.signature !== null && (
              <img
                src={footer.signature.imageDataUrl}
                width={footer.signature.widthPx}
                height={footer.signature.heightPx}
                alt={t`Signature of ${signer}`}
                className="h-auto max-h-16 w-auto max-w-48 object-contain"
              />
            )}
            {footer.signatureLine === 'wet' && (
              <div className="mt-6 w-48 border-t border-control pt-0.5 text-center">
                <p>{t`Signature`}</p>
              </div>
            )}
            <p className="font-semibold">{signer}</p>
            {/* Beside the QR there is room for one number a line. */}
            <p className={link !== null ? 'flex flex-col items-end' : undefined}>
              {prc !== null && <span className="whitespace-nowrap">{t`PRC No. ${prc}`}</span>}
              {link === null && prc !== null && ptr !== null && (
                <span aria-hidden="true">{' · '}</span>
              )}
              {ptr !== null && <span className="whitespace-nowrap">{t`PTR No. ${ptr}`}</span>}
            </p>
          </div>
        </div>
      }
    >
      {mark && (
        // The words are drawn by CSS: they are decoration (the page says it in text at the top and
        // the foot), and faint on purpose, which a contrast check would rightly refuse as text.
        <div
          aria-hidden="true"
          data-mark={mark}
          className="pointer-events-none absolute inset-0 z-10 flex -rotate-30 select-none items-center justify-center text-center text-print-watermark text-ink-muted opacity-15 after:content-[attr(data-mark)]"
        />
      )}
      <div data-sheet-content className="flex flex-col gap-2 pt-2 text-print-body text-ink">
        <p className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 break-words">
            <span className="text-ink-secondary">{t`Patient`}</span>
            <span className="ml-1 font-semibold">{patient.fullName}</span>
          </span>
          <span className="shrink-0">
            {formatPlainDate({ date: patient.date, style: 'medium' })}
          </span>
        </p>
        <p className="break-words">{who}</p>
        <div className="flex items-center justify-between gap-2">
          <RxSign />
          {!notIssued && document.prescriptionNumber !== null && (
            <p className="font-bold">{document.prescriptionNumber}</p>
          )}
        </div>
        {items.length > 0 && (
          <ol start={firstNumber} className="flex list-decimal flex-col gap-1.5 pl-5">
            {items.map((item) => {
              const details = [item.strength, item.dosageForm]
                .filter((part) => part !== null)
                .join(' · ');
              const sig = [item.instructions, item.duration].filter((part) => part !== null);
              const instructions = sig.join(' · ');
              return (
                <li key={item.position} className="text-print-medicine">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 break-words">
                      <span className="font-semibold">{item.genericName}</span>
                      {details && <span className="ml-1">{details}</span>}
                    </p>
                    {item.quantity !== null && <span className="shrink-0">{item.quantity}</span>}
                  </div>
                  {item.brandName !== null && (
                    <p className="break-words">{`(${item.brandName})`}</p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{t`Sig: ${instructions}`}</p>
                </li>
              );
            })}
          </ol>
        )}
        {continued && <p className="text-print-small italic">{t`Continued on the next page`}</p>}
        {notes && document.notes !== null && (
          <p data-sheet-notes className="whitespace-pre-wrap break-words">
            {document.notes}
          </p>
        )}
      </div>
    </PrintPage>
  );
}

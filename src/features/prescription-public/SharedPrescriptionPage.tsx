import { Trans, useLingui } from '@lingui/react/macro';
import { ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { LanguageSelect } from '@/features/language/LanguageSelect.tsx';
import { PrescriptionPages } from '@/features/prescriptions/print/PrescriptionSheet.tsx';
import { useSheetPages } from '@/features/prescriptions/print/use-sheet-pages.ts';
import { deviceTimeZone, formatMomentWithZone } from '@/lib/datetime/index.ts';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';
import { saveBlob } from '@/lib/download.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import {
  useSharedPrescription,
  useSharedPrescriptionPdf,
  type SharedPrescription,
} from './api/shared-prescription.ts';

/** The page's frame: no app shell, no menus, no clinic (PS-8). */
function Frame({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-reading flex-col gap-6 px-4 py-6 outline-none md:py-12 print:max-w-none print:p-0"
    >
      {/* React puts these in the document head while the page is shown, and removes them after. */}
      <meta name="referrer" content="no-referrer" />
      <meta name="robots" content="noindex" />
      {children}
      <div className="print:hidden">
        <LanguageSelect />
      </div>
    </main>
  );
}

function Shown({ token, shared }: { token: string; shared: SharedPrescription }) {
  const { t } = useLingui();
  const { prescription } = shared;
  const { pages, measurer } = useSheetPages(prescription);
  const pdf = useSharedPrescriptionPdf();
  const [failure, setFailure] = useState<ApiError>();
  const number = prescription.prescriptionNumber ?? '';
  const clinic = prescription.header.clinicName;
  const issued = formatPlainDate({ date: prescription.patient.date, style: 'medium' });
  const until = formatMomentWithZone({ iso: shared.expiresAt, timeZone: deviceTimeZone() });
  const oneForNow = [{ items: prescription.items.map((_, index) => index), notes: true }];

  async function download(): Promise<void> {
    setFailure(undefined);
    try {
      const blob = await pdf.mutateAsync(token);
      saveBlob({ blob, fileName: `${number || 'prescription'}.pdf` });
    } catch (error) {
      setFailure(asApiError(error));
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 print:hidden">
        <h1>
          {number ? (
            <Trans>
              Prescription <span className="whitespace-nowrap">{number}</span>
            </Trans>
          ) : (
            t`Prescription`
          )}
        </h1>
        <p className="flex items-start gap-3 rounded-lg border-2 border-success-border bg-success-bg p-4 font-semibold text-success">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
          <span>{t`Verified: issued by ${clinic} on ${issued}`}</span>
        </p>
        <p>
          <Trans>
            This link works until <span className="whitespace-nowrap">{until}</span>.
          </Trans>
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            loading={pdf.isPending}
            loadingText={t`Preparing…`}
            onClick={() => void download()}
          >
            {t`Download PDF`}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              window.print();
            }}
          >
            {t`Print`}
          </Button>
        </div>
        {failure && (
          <ErrorState
            message={
              failure.code === 'NOT_FOUND'
                ? t`This link is not valid. Ask the clinic for a new one.`
                : messageForError(failure)
            }
            requestId={failure.requestId}
          />
        )}
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <PrescriptionPages document={prescription} pages={pages ?? oneForNow} />
      </div>
      {measurer}
    </>
  );
}

/**
 * A prescription opened from its share link or QR, by a patient or a pharmacy, with no sign-in
 * (plans/10-prescription-sharing.md, 10.21). Every refusal says the same thing, as the API does on
 * purpose (PS-9). The token is never put in the title (PS-10).
 */
export function SharedPrescriptionPage({ token }: { token: string }) {
  const { t } = useLingui();
  usePageTitle(t`Prescription`);
  const shared = useSharedPrescription(token);

  if (shared.isPending) {
    return (
      <Frame>
        <LoadingState label={t`Loading the prescription…`} />
      </Frame>
    );
  }
  if (!shared.data) {
    const error = asApiError(shared.error);
    const words =
      error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED'
        ? t`This link is not valid. Ask the clinic for a new one.`
        : error.code === 'RATE_LIMITED'
          ? t`Too many tries. Wait a minute and try again.`
          : undefined;
    return (
      <Frame>
        <h1>{t`Prescription`}</h1>
        {words ? (
          <p>{words}</p>
        ) : (
          <ErrorState
            message={messageForError(error)}
            requestId={error.requestId}
            onRetry={() => {
              void shared.refetch();
            }}
          />
        )}
      </Frame>
    );
  }
  return (
    <Frame>
      <Shown token={token} shared={shared.data} />
    </Frame>
  );
}

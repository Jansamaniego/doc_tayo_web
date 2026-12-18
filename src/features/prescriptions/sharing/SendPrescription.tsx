import { useLingui } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { asApiError, type ApiError } from '@/api/errors.ts';
import { messageForError } from '@/api/error-messages.ts';
import { useActiveTenantId } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { ErrorState } from '@/design-system/components/state-views.tsx';
import { saveBlob } from '@/lib/download.ts';

import { usePrescriptionPdf } from '../api/pdf.ts';
import { EmailDialog } from './EmailDialog.tsx';
import { ShareLinkDialog } from './ShareLinkDialog.tsx';
import { ShareDialog } from './ShareDialog.tsx';

/** Whether this browser's share sheet takes a PDF (Chrome and Edge on Android and Windows, Safari). */
function canShareFiles(): boolean {
  if (typeof navigator.canShare !== 'function') return false;
  const probe = new File([], 'probe.pdf', { type: 'application/pdf' });
  return navigator.canShare({ files: [probe] });
}

/**
 * Getting a signed prescription to the patient (plans/10-prescription-sharing.md, 10.18): **Share…**
 * through the device's share sheet where it takes files, **Download PDF**, **Email to patient**
 * (10.19) and **Share link** (10.20) everywhere. The PDF is
 * asked for on each press and never kept (PS-2). Shown only for an issued prescription (PS-1).
 */
export function SendPrescription({
  encounterId,
  patientId,
  prescriptionNumber,
  timeZone,
}: {
  encounterId: string;
  patientId: string;
  prescriptionNumber: string;
  /** The branch's zone, for the share link's expiry. */
  timeZone: string;
}) {
  const { t } = useLingui();
  const headingId = useId();
  const queryClient = useQueryClient();
  const tenantId = useActiveTenantId();
  const pdf = usePrescriptionPdf();
  const [shareable] = useState(canShareFiles);
  const [pressed, setPressed] = useState<'share' | 'download' | null>(null);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [emailing, setEmailing] = useState(false);
  const [linking, setLinking] = useState(false);
  const fileName = `${prescriptionNumber}.pdf`;

  async function fetchPdf(action: 'share' | 'download'): Promise<Blob | null> {
    setFailure(null);
    setPressed(action);
    try {
      return await pdf.mutateAsync(encounterId);
    } catch (error) {
      const refusal = asApiError(error);
      setFailure(refusal);
      // Not issued or voided after all: the page is out of date.
      if (refusal.code === 'PRESCRIPTION_NOT_ISSUED' || refusal.code === 'CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: [tenantId, 'encounters', 'detail'] });
      }
      return null;
    } finally {
      setPressed(null);
    }
  }

  async function share(): Promise<void> {
    const blob = await fetchPdf('share');
    if (blob) setFile(new File([blob], fileName, { type: 'application/pdf' }));
  }

  async function download(): Promise<void> {
    const blob = await fetchPdf('download');
    if (blob) saveBlob({ blob, fileName });
  }

  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="text-label font-bold">
        {t`Send to the patient`}
      </h3>
      <div className="flex flex-wrap gap-3">
        {shareable && (
          <Button
            variant="secondary"
            loading={pressed === 'share'}
            loadingText={t`Preparing…`}
            onClick={() => void share()}
          >
            {t`Share…`}
          </Button>
        )}
        <Button
          variant="secondary"
          loading={pressed === 'download'}
          loadingText={t`Preparing…`}
          onClick={() => void download()}
        >
          {t`Download PDF`}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setEmailing(true);
          }}
        >
          {t`Email to patient`}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setLinking(true);
          }}
        >
          {t`Share link`}
        </Button>
      </div>
      {failure && <ErrorState message={messageForError(failure)} requestId={failure.requestId} />}
      {linking && (
        <ShareLinkDialog
          encounterId={encounterId}
          prescriptionNumber={prescriptionNumber}
          timeZone={timeZone}
          onClose={() => {
            setLinking(false);
          }}
        />
      )}
      {emailing && (
        <EmailDialog
          encounterId={encounterId}
          patientId={patientId}
          prescriptionNumber={prescriptionNumber}
          onClose={() => {
            setEmailing(false);
          }}
        />
      )}
      {file && (
        <ShareDialog
          prescriptionNumber={prescriptionNumber}
          file={file}
          onClose={() => {
            setFile(null);
          }}
        />
      )}
    </div>
  );
}

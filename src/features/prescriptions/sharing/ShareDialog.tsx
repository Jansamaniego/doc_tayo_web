import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';

// Checked by name: a DOMException is not an Error in every browser.
const isNamed = (error: unknown, name: string): boolean =>
  typeof error === 'object' && error !== null && 'name' in error && error.name === name;

/**
 * The second press of Share (plans/10-prescription-sharing.md Q62): the PDF is already here, so Send
 * opens the device's share sheet straight away, while the browser still counts it as the person's
 * own press. Closing the sheet says nothing (PS-7). The file lives only while this dialog is open.
 */
export function ShareDialog({
  prescriptionNumber,
  file,
  onClose,
}: {
  prescriptionNumber: string;
  file: File;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send(): Promise<void> {
    setProblem(null);
    setSending(true);
    try {
      await navigator.share({ files: [file], title: t`Prescription ${prescriptionNumber}` });
      onClose();
    } catch (error) {
      if (isNamed(error, 'AbortError')) onClose();
      else if (isNamed(error, 'NotAllowedError'))
        setProblem(t`Your browser stopped the share. Press Send again.`);
      else setProblem(t`The share sheet could not open. Use Download PDF instead.`);
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Share prescription ${prescriptionNumber}`}
      description={t`Choose the app and the person in the next step.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button loading={sending} onClick={() => void send()}>
            {t`Send`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Alert variant="warning">{t`Check the recipient before sending.`}</Alert>
        {problem && <Alert variant="danger">{problem}</Alert>}
      </div>
    </Dialog>
  );
}

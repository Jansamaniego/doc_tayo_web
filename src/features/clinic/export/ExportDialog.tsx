import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { asApiError, type ApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { PasswordField } from '@/design-system/components/text-fields.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { ActionWithReason } from '@/design-system/patterns/permission.tsx';
import { useRateLimitReason } from '@/features/auth/rate-limit.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { saveBlob } from '@/lib/download.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';
import { can } from '@/lib/permissions.ts';

import { useClinicExport } from '../api/export.ts';

/** Asks for the password again, then saves the file. Mounted only while open: nothing typed is kept. */
export function ExportDialog({ timeZone, onClose }: { timeZone: string; onClose: () => void }) {
  const { t } = useLingui();
  const session = useSession();
  const clinic = useOpenedClinic();
  const exporting = useClinicExport();
  const [password, setPassword] = useState('');
  const [medical, setMedical] = useState(false);
  const [passwordProblem, setPasswordProblem] = useState<string | undefined>();
  const [failure, setFailure] = useState<ApiError | undefined>();
  const waitReason = useRateLimitReason(failure);
  // Medical records need `encounters.read` as well (OP-11).
  const mayReadRecords =
    session.status === 'signed-in' && can(session.permissions, 'encounters.read');

  function refused(error: ApiError): void {
    const detail = error.details.find(({ field }) => field === 'currentPassword');
    const code = detail?.code ?? error.code;
    if (code === 'PASSWORD_INCORRECT') setPasswordProblem(t`The password is incorrect.`);
    else if (detail) setPasswordProblem(detail.message);
    else setFailure(error);
  }

  async function send(): Promise<void> {
    setFailure(undefined);
    setPasswordProblem(undefined);
    if (password === '') {
      setPasswordProblem(t`Enter your password.`);
      return;
    }
    try {
      const { blob, fileName } = await exporting.mutateAsync({
        tenantId: clinic.tenantId,
        currentPassword: password,
        includeMedicalRecords: mayReadRecords && medical,
      });
      saveBlob({ blob, fileName: fileName ?? `doctayo-export-${todayInZone({ timeZone })}.zip` });
      notify.success(t`The file was downloaded.`);
      onClose();
    } catch (error) {
      refused(asApiError(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // The file is on its way: closing now would save it after the person had left.
        if (!open && !exporting.isPending) onClose();
      }}
      title={t`Download the clinic’s data`}
      description={t`The file holds patients’ personal data: keep it somewhere safe. Every owner gets an email about each download.`}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <PasswordField
          label={t`Current password`}
          autoComplete="current-password"
          value={password}
          error={passwordProblem}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        {mayReadRecords && (
          <Checkbox
            label={t`Include medical records`}
            checked={medical}
            onCheckedChange={(checked) => {
              setMedical(checked === true);
            }}
          />
        )}
        {failure && failure.code !== 'RATE_LIMITED' && (
          <SaveFailure error={failure} openedIn={clinic} />
        )}
        <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
          <Button variant="secondary" disabled={exporting.isPending} onClick={onClose}>
            {t`Cancel`}
          </Button>
          <ActionWithReason
            type="submit"
            // As wide as Cancel on a phone, where the two are stacked.
            className="w-full md:w-auto"
            loading={exporting.isPending}
            loadingText={t`Preparing the file…`}
            reason={waitReason}
          >
            {t`Download`}
          </ActionWithReason>
        </div>
      </form>
    </Dialog>
  );
}

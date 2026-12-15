import { useLingui } from '@lingui/react/macro';
import { useRef, useState } from 'react';

import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { PractitionerPicker } from '@/features/appointments/form/PractitionerPicker.tsx';
import type { Branch } from '@/features/clinic/api/branches.ts';
import { useDirectory } from '@/features/practitioners/api/directory.ts';
import { SaveFailure, useKeptForClinic, useOpenedClinic } from '@/lib/opened-clinic.tsx';

import type { Encounter } from '../api/encounters.ts';
import type { ConsultationWrites } from '../record/use-consultation-writes.ts';
import { WriteNotSent } from '../write-queue.ts';

const FORM_ID = 'hand-over-form';

function HandOverDialog({
  encounter,
  branch,
  writes,
  onClose,
}: {
  encounter: Encounter;
  branch: Branch;
  writes: ConsultationWrites;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const clinic = useOpenedClinic();
  const { tenantId } = clinic;
  const everyone = useDirectory({ practitionersOnly: true });
  const here = useDirectory({ practitionersOnly: true, branchId: branch.id });
  const practitioners = useKeptForClinic({ data: everyone.data, tenantId }) ?? [];
  const atBranch = useKeptForClinic({ data: here.data, tenantId }) ?? [];
  const current = encounter.practitioner;
  const [chosen, setChosen] = useState(current.membershipId);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<ApiError>();
  const [notice, setNotice] = useState<string>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  async function send(): Promise<void> {
    if (busy.current) return;
    setFailure(undefined);
    setNotice(undefined);
    if (chosen === '' || chosen === current.membershipId) {
      setFieldError(t`Choose another practitioner.`);
      return;
    }
    setFieldError(undefined);
    busy.current = true;
    setSending(true);
    try {
      await writes.save({ practitionerMembershipId: chosen });
      onClose();
    } catch (error) {
      if (error instanceof WriteNotSent) {
        setNotice(t`An earlier change to this consultation was not saved. Press Hand over again.`);
        return;
      }
      const apiError = asApiError(error);
      if (apiError.code === 'NOT_A_PRACTITIONER') {
        setChosen('');
        setFieldError(t`This practitioner can no longer be chosen.`);
        void everyone.refetch();
        void here.refetch();
      } else {
        setFailure(apiError);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t`Change practitioner`}
      description={t`The practitioner you choose will be the only one who can sign this consultation.`}
      dirty={chosen !== current.membershipId && !sending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={FORM_ID}
            loading={sending}
            loadingText={t`Handing over…`}
          >
            {t`Hand over`}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {notice && <Alert variant="warning">{notice}</Alert>}
        {failure && <SaveFailure error={failure} openedIn={clinic} />}
        <PractitionerPicker
          everyone={practitioners.filter((entry) => entry.practitioner?.isActive)}
          atBranch={new Set(atBranch.map((entry) => entry.membershipId))}
          branchName={branch.name}
          value={chosen}
          onChange={(next) => {
            setChosen(next);
            setFieldError(undefined);
          }}
          error={fieldError}
          booked={{ value: current.membershipId, label: current.displayName }}
        />
      </form>
    </Dialog>
  );
}

/** Hands the draft to another practitioner (P10-14), who is then the only one who can sign it. */
export function HandOver({
  encounter,
  branch,
  writes,
}: {
  encounter: Encounter;
  branch: Branch;
  writes: ConsultationWrites;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t`Change practitioner`}
        </Button>
      </div>
      {open && (
        <HandOverDialog
          encounter={encounter}
          branch={branch}
          writes={writes}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

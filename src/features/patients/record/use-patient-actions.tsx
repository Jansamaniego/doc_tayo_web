import { useLingui } from '@lingui/react/macro';
import { useState, type ReactNode } from 'react';

import { asApiError, type ApiError } from '@/api/errors.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { Button } from '@/design-system/components/button.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { AppButtonLink, useGoTo } from '@/lib/app-link.tsx';

import { useRestorePatient, type Patient } from '../api/patients.ts';
import { SaveFailure, useOpenedClinic } from '@/lib/opened-clinic.tsx';
import { patientFullName } from '../patient-name.ts';
import { ArchiveDialog } from './ArchiveDialog.tsx';

export interface PatientActionsResult {
  /** The page's one primary action, if this person has one. */
  primary: ReactNode;
  /** The rest, for the header's More actions menu. */
  more: { label: string; onSelect: () => void; tone?: 'danger' }[];
  /** Failures and the open dialog: render them on the page. */
  panel: ReactNode;
}

/**
 * The record's actions (plans/17-ui-revamp.md §4): Book a visit is the one primary action; Edit and
 * Archive go under More. An archived patient's primary action is Restore. Without booking, Edit is
 * the primary action.
 */
export function usePatientActions({
  patient,
  mayManage,
  mayBook,
}: {
  patient: Patient;
  mayManage: boolean;
  mayBook: boolean;
}): PatientActionsResult {
  const { t } = useLingui();
  const goTo = useGoTo();
  const clinic = useOpenedClinic();
  const restore = useRestorePatient();
  const [asking, setAsking] = useState<'archive' | 'restore' | undefined>();
  const [failure, setFailure] = useState<ApiError | undefined>();
  const archived = patient.archivedAt !== null;
  const name = patientFullName(patient);
  const ask = (action: 'archive' | 'restore'): void => {
    setFailure(undefined);
    setAsking(action);
  };
  const close = (): void => {
    setAsking(undefined);
  };

  function bringBack(): void {
    restore.mutate(
      { patientId: patient.id, tenantId: clinic.tenantId, version: patient.version },
      {
        onSuccess: () => {
          notify.success(t`${name} is restored.`);
        },
        onError: (error) => {
          setFailure(asApiError(error));
        },
      },
    );
  }

  /** The words for an answer that means the record changed under the person. */
  const stale =
    failure?.code === 'CONFLICT'
      ? t`This patient was already archived or restored by someone else.`
      : failure?.code === 'VERSION_CONFLICT'
        ? t`Someone else changed this patient. Check the record, then try again.`
        : undefined;

  const editHref = `/patients/${patient.id}/edit`;
  // An archived patient cannot be booked until restored.
  const book = mayBook && !archived;
  const primary = archived ? (
    mayManage && (
      <Button
        loading={restore.isPending}
        loadingText={t`Restoring…`}
        onClick={() => {
          ask('restore');
        }}
      >
        {t`Restore`}
      </Button>
    )
  ) : book ? (
    <AppButtonLink
      href={`/appointments/new?patient=${patient.id}`}
    >{t`Book a visit`}</AppButtonLink>
  ) : (
    mayManage && <AppButtonLink href={editHref}>{t`Edit`}</AppButtonLink>
  );
  const editInMenu = mayManage && (archived || book);
  const more = [
    ...(editInMenu
      ? [
          {
            label: t`Edit`,
            onSelect: () => {
              goTo(editHref);
            },
          },
        ]
      : []),
    ...(mayManage && !archived
      ? [
          {
            label: t`Archive`,
            tone: 'danger' as const,
            onSelect: () => {
              ask('archive');
            },
          },
        ]
      : []),
  ];

  const panel = (
    <>
      {failure &&
        (stale ? (
          <Alert
            variant="warning"
            onDismiss={() => {
              setFailure(undefined);
            }}
          >
            {stale}
          </Alert>
        ) : (
          <SaveFailure error={failure} openedIn={clinic} />
        ))}
      {asking === 'archive' && (
        <ArchiveDialog
          patient={patient}
          onClose={close}
          onArchived={() => {
            close();
            notify.success(t`${name} is archived.`);
          }}
          onStale={(error) => {
            close();
            setFailure(error);
          }}
        />
      )}
      {asking === 'restore' && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) close();
          }}
          title={t`Restore ${name}?`}
          description={t`They will appear in the patient list and in search again.`}
          confirmLabel={t`Restore`}
          destructive={false}
          onConfirm={bringBack}
        />
      )}
    </>
  );
  return { primary: primary || undefined, more, panel };
}

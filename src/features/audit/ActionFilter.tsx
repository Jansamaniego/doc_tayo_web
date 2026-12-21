import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Button } from '@/design-system/components/button.tsx';
import { CheckboxGroup } from '@/design-system/components/choice-fields.tsx';
import { Dialog } from '@/design-system/components/dialog.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';

import { useAuditActions, type AuditAction } from './api/audit.ts';

/** The actions to look for, in a dialog grouped by category (Q74). None chosen means all. */
export function ActionFilter({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const actions = useAuditActions();
  const chosen = value.length;
  const categories: Partial<Record<string, string>> = {
    account: t`Account`,
    clinic: t`Clinic`,
    staff: t`Staff`,
    patients: t`Patients`,
    clinical_summary: t`Clinical summary`,
    appointments: t`Appointments`,
    services: t`Services`,
    consultations: t`Consultations`,
    prescriptions: t`Prescriptions`,
    audit: t`Audit log`,
  };
  const groups = new Map<string, AuditAction[]>();
  for (const action of actions.data ?? []) {
    groups.set(action.category, [...(groups.get(action.category) ?? []), action]);
  }

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        {chosen === 0 ? t`Actions: all` : plural(chosen, { other: 'Actions: # chosen' })}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t`Choose actions`}
        description={t`With none chosen, every action is shown.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                onChange([]);
              }}
            >
              {t`Clear`}
            </Button>
            <Button
              onClick={() => {
                setOpen(false);
              }}
            >
              {t`Done`}
            </Button>
          </>
        }
      >
        {actions.isError ? (
          <ErrorState
            message={messageForError(asApiError(actions.error))}
            requestId={asApiError(actions.error).requestId}
            onRetry={() => {
              void actions.refetch();
            }}
          />
        ) : !actions.data ? (
          <LoadingState label={t`Loading the actions…`} />
        ) : (
          <div className="flex flex-col gap-6">
            {[...groups].map(([category, list]) => {
              const keys: string[] = list.map((item) => item.action);
              return (
                <CheckboxGroup
                  key={category}
                  legend={categories[category] ?? category}
                  options={list.map((item) => ({ value: item.action, label: item.label }))}
                  value={value.filter((key) => keys.includes(key))}
                  onChange={(next) => {
                    onChange([...value.filter((key) => !keys.includes(key)), ...next]);
                  }}
                />
              );
            })}
          </div>
        )}
      </Dialog>
    </>
  );
}

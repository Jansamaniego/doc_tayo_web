import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { useActiveTenantId, useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { can } from '@/lib/permissions.ts';

import { ExportDialog } from './ExportDialog.tsx';

/** The owner's copy of everything the clinic holds (`tenant.export`, Q76). */
export function ExportSection({ timeZone }: { timeZone: string }) {
  const { t } = useLingui();
  const session = useSession();
  const tenantId = useActiveTenantId();
  /** The clinic the dialog was opened for. */
  const [openFor, setOpenFor] = useState<string | null>(null);
  if (session.status !== 'signed-in' || !can(session.permissions, 'tenant.export')) return null;

  return (
    <section
      aria-labelledby="clinic-export"
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id="clinic-export" className="text-h3">
        {t`The clinic’s data`}
      </h2>
      <p className="text-ink-secondary">
        {t`A ZIP file of spreadsheets with the clinic’s records. It can be downloaded three times a day.`}
      </p>
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setOpenFor(tenantId);
          }}
        >
          {t`Download the clinic’s data…`}
        </Button>
      </div>
      {openFor !== null && openFor === tenantId && (
        <ExportDialog
          timeZone={timeZone}
          onClose={() => {
            setOpenFor(null);
          }}
        />
      )}
    </section>
  );
}

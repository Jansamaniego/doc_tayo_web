import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { useActiveTenantId, useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Card, CardBody, CardHeader } from '@/design-system/components/card.tsx';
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
    <Card labelledBy="clinic-export">
      <CardHeader id="clinic-export" title={t`The clinic’s data`} headingLevel={2} />
      <CardBody>
        <div className="flex flex-col gap-4">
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
        </div>
      </CardBody>
    </Card>
  );
}

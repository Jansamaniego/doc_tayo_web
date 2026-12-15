import { useLingui } from '@lingui/react/macro';
import { useId, useState } from 'react';

import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { Pagination } from '@/design-system/components/pagination.tsx';
import { EmptyState } from '@/design-system/components/state-views.tsx';
import { AppLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

import { useConsultationHistory } from './use-consultation-history.tsx';

const PAGE_SIZE = 20;

function History({ patientId }: { patientId: string }) {
  const { t } = useLingui();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [includeVoided, setIncludeVoided] = useState(false);
  const { history, columns, startedLabel, loading, error } = useConsultationHistory({
    patientId,
    page,
    pageSize,
    includeVoided,
  });

  return (
    <div className="flex flex-col gap-3">
      <Checkbox
        label={t`Show voided`}
        checked={includeVoided}
        onCheckedChange={(checked) => {
          setIncludeVoided(checked === true);
          setPage(1);
        }}
      />
      <DataTable
        caption={t`Consultations`}
        // The patient page is a narrow column: cards on every screen.
        layout="cards"
        columns={columns((row) => (
          <AppLink href={`/consultations/${row.id}`}>{startedLabel(row)}</AppLink>
        ))}
        rows={history.data?.data ?? []}
        rowKey={(row) => row.id}
        loading={loading ? t`Loading consultations…` : undefined}
        empty={<EmptyState title={t`No consultations yet`} />}
        error={error}
      />
      {history.data && (
        <Pagination
          meta={history.data.meta}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

/**
 * A patient's consultations on their page (P10-18), for clinical staff only. Every read of the
 * history is written to the clinic's audit log, so nothing is read until the person asks.
 */
export function PatientConsultations({ patientId }: { patientId: string }) {
  const { t } = useLingui();
  const heading = useId();
  const session = useSession();
  const [shown, setShown] = useState(false);
  if (session.status !== 'signed-in' || !can(session.permissions, 'encounters.read')) return null;
  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id={heading} className="text-h3">
        {t`Consultations`}
      </h2>
      {shown ? (
        <History patientId={patientId} />
      ) : (
        <>
          <p>{t`Opening this patient’s consultations is recorded in the clinic’s audit log.`}</p>
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setShown(true);
              }}
            >
              {t`Show consultations`}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

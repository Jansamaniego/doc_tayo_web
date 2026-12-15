import { useLingui } from '@lingui/react/macro';
import { useId, useState } from 'react';

import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Pagination } from '@/design-system/components/pagination.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { can } from '@/lib/permissions.ts';

import { PastRecord } from './PastRecord.tsx';
import { useConsultationHistory } from './use-consultation-history.tsx';

/** Few at a time, so that today's note stays close. */
const PAGE_SIZE = 5;
const PAGE_SIZES = [5, 10, 20];

function Entries({ patientId, encounterId }: { patientId: string; encounterId: string }) {
  const { t } = useLingui();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  /** The one past record being read, if any. */
  const [open, setOpen] = useState<string>();
  const { history, columns, startedLabel, loading, error } = useConsultationHistory({
    patientId,
    page,
    pageSize,
    includeVoided: false,
  });

  if (error) return <ErrorState {...error} />;
  if (loading || !history.data) {
    return <LoadingState label={t`Loading consultations…`} variant="skeleton" />;
  }
  const { data: rows, meta } = history.data;
  // The open consultation is in the patient's history too: alone, it is no past one.
  if (meta.totalItems <= 1 && rows.every((row) => row.id === encounterId)) {
    return <EmptyState title={t`No past consultations`} />;
  }
  const parts = columns(startedLabel);

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={t`Past consultations`} className="flex flex-col gap-3">
        {rows.map((row) => {
          // Shown, so that the page counts stay true; it is the record on this page.
          if (row.id === encounterId) {
            return (
              <li key={row.id} className="rounded-lg border border-divider p-4 text-ink-secondary">
                {t`This consultation`}
              </li>
            );
          }
          const shown = open === row.id;
          const when = startedLabel(row);
          return (
            <li key={row.id} className="flex flex-col gap-3 rounded-lg border border-divider p-4">
              <dl className="flex flex-col gap-2">
                {parts.map((part) => (
                  <div key={part.id} className="flex flex-col">
                    <dt className="text-small text-ink-muted">{part.header}</dt>
                    <dd className="font-semibold">{part.cell(row)}</dd>
                  </div>
                ))}
              </dl>
              <div>
                {/* One button that opens and closes, so the focus stays where it was pressed. */}
                <Button
                  variant="secondary"
                  aria-expanded={shown}
                  onClick={() => {
                    setOpen(shown ? undefined : row.id);
                  }}
                >
                  {shown ? t`Hide record` : t`View`}{' '}
                  <span className="sr-only">
                    {shown ? t`of ${when}` : t`the consultation of ${when}`}
                  </span>
                </Button>
              </div>
              {shown && <PastRecord encounterId={row.id} />}
            </li>
          );
        })}
      </ul>
      {meta.totalItems > PAGE_SIZE && (
        <Pagination
          meta={meta}
          pageSizeOptions={PAGE_SIZES}
          onPageChange={(next) => {
            setOpen(undefined);
            setPage(next);
          }}
          onPageSizeChange={(size) => {
            setOpen(undefined);
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

/**
 * The patient's other consultations, beside the one being written (P10-23). Every read of the history
 * and of a record is written to the audit log, so nothing is read until asked. Hiding the section
 * keeps what was read, so showing it again reads nothing.
 */
export function PastConsultations({
  patientId,
  encounterId,
}: {
  patientId: string;
  /** The consultation on this page. */
  encounterId: string;
}) {
  const { t } = useLingui();
  const heading = useId();
  const session = useSession();
  const [asked, setAsked] = useState(false);
  const [visible, setVisible] = useState(false);
  if (session.status !== 'signed-in' || !can(session.permissions, 'encounters.read')) return null;
  return (
    <section
      aria-labelledby={heading}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-6 shadow-1"
    >
      <h2 id={heading} className="text-h3">
        {t`Past consultations`}
      </h2>
      {!asked && (
        <p>{t`Opening this patient’s consultations is recorded in the clinic’s audit log.`}</p>
      )}
      <div>
        <Button
          variant="secondary"
          aria-expanded={visible}
          onClick={() => {
            setAsked(true);
            setVisible(!visible);
          }}
        >
          {visible ? t`Hide past consultations` : t`Show past consultations`}
        </Button>
      </div>
      {asked && (
        <div hidden={!visible}>
          <Entries patientId={patientId} encounterId={encounterId} />
        </div>
      )}
    </section>
  );
}

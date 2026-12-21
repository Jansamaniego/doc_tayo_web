import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { useActiveTenantId, useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { DateRangePicker } from '@/design-system/components/date-fields.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { EmptyState, ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { FilterBar } from '@/design-system/patterns/filter-bar.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { useMembers } from '@/features/staff/api/members.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { addDays, comparePlainDates } from '@/lib/datetime/plain-date.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { ActionFilter } from './ActionFilter.tsx';
import { retryable, useAuditLog, type AuditFilters } from './api/audit.ts';
import { AuditEntryItem } from './AuditEntry.tsx';

const DEFAULT_DAYS = 7;
const MAX_DAYS = 92;
const ALL_STAFF = 100;

function StaffField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useLingui();
  const members = useMembers({ pageSize: ALL_STAFF });
  return (
    <SelectField
      label={t`Staff member`}
      value={value}
      onChange={onChange}
      emptyOption={t`Everyone`}
      options={(members.data?.data ?? []).map((member) => ({
        value: member.membershipId,
        label: member.fullName,
      }))}
    />
  );
}

function describe(error: ApiError): string {
  return error.details.map((detail) => detail.message).join(' ') || messageForError(error);
}

function Entries({
  filters,
  round,
  timeZone,
}: {
  filters: AuditFilters;
  round: number;
  timeZone: string;
}) {
  const { t } = useLingui();
  const session = useSession();
  const linkPatient = session.status === 'signed-in' && can(session.permissions, 'patients.read');
  const log = useAuditLog({ filters, round });
  const entries = log.data?.pages.flatMap((page) => page.data) ?? [];
  const count = entries.length;
  const error = log.isError ? asApiError(log.error) : undefined;
  const failed = error && (
    <ErrorState
      message={describe(error)}
      requestId={error.requestId}
      onRetry={
        retryable(error)
          ? () => {
              void (log.data ? log.fetchNextPage() : log.refetch());
            }
          : undefined
      }
    />
  );

  if (!log.data) return failed ?? <LoadingState label={t`Loading the audit log…`} />;
  if (count === 0) return <EmptyState title={t`Nothing was recorded for these filters`} />;
  return (
    <>
      <p role="status">{plural(count, { one: 'Showing # entry', other: 'Showing # entries' })}</p>
      <ol aria-label={t`Entries`} className="flex flex-col gap-3">
        {entries.map((entry) => (
          <AuditEntryItem
            key={entry.id}
            entry={entry}
            timeZone={timeZone}
            linkPatient={linkPatient}
          />
        ))}
      </ol>
      {failed}
      {!failed && log.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            loading={log.isFetchingNextPage}
            loadingText={t`Loading…`}
            onClick={() => void log.fetchNextPage()}
          >
            {t`Load more`}
          </Button>
        </div>
      )}
    </>
  );
}

/** The filters being chosen, and the ones the list was read with: only Apply moves one to the other. */
function AuditLog({ timeZone }: { timeZone: string }) {
  const { t } = useLingui();
  const session = useSession();
  const mayListStaff = session.status === 'signed-in' && can(session.permissions, 'members.read');
  const [draft, setDraft] = useState<AuditFilters>(() => {
    const today = todayInZone({ timeZone });
    return {
      from: addDays({ date: today, days: 1 - DEFAULT_DAYS }),
      to: today,
      actions: [],
      actorMembershipId: '',
    };
  });
  const [applied, setApplied] = useState({ filters: draft, round: 0 });
  const [problem, setProblem] = useState<string | undefined>();

  function apply(): void {
    const { from, to } = draft;
    if (!from || !to) {
      setProblem(t`Choose both dates.`);
      return;
    }
    // The picker already says when the end is before the start.
    if (comparePlainDates(to, from) < 0) return;
    if (comparePlainDates(to, addDays({ date: from, days: MAX_DAYS - 1 })) > 0) {
      setProblem(t`Choose a range of at most 92 days.`);
      return;
    }
    setProblem(undefined);
    setApplied(({ round }) => ({ filters: draft, round: round + 1 }));
  }

  return (
    <>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <FilterBar label={t`Filter the audit log`}>
          <DateRangePicker
            legend={t`Dates`}
            value={draft}
            onChange={({ from, to }) => {
              setDraft((current) => ({ ...current, from, to }));
            }}
          />
          {mayListStaff && (
            <div className="w-full md:w-64">
              <StaffField
                value={draft.actorMembershipId}
                onChange={(actorMembershipId) => {
                  setDraft((current) => ({ ...current, actorMembershipId }));
                }}
              />
            </div>
          )}
          <ActionFilter
            value={draft.actions}
            onChange={(actions) => {
              setDraft((current) => ({ ...current, actions }));
            }}
          />
          <div className="self-end">
            <Button type="submit">{t`Apply`}</Button>
          </div>
        </FilterBar>
        {problem && (
          <p role="alert" className="font-semibold text-danger">
            {problem}
          </p>
        )}
      </form>
      <Entries filters={applied.filters} round={applied.round} timeZone={timeZone} />
    </>
  );
}

/** Who did and opened what in the clinic (`audit.read`). Filters stay in the page, not the address (OP-5). */
export function AuditLogPage() {
  const { t } = useLingui();
  usePageTitle(t`Audit log`);
  const tenantId = useActiveTenantId();
  const clinic = useClinicProfile();

  return (
    <PageLayout width="reading">
      <PageHeader title={t`Audit log`} />
      {clinic.data ? (
        // Another clinic starts afresh: its staff and its days are its own.
        <AuditLog key={tenantId} timeZone={clinic.data.timezone} />
      ) : clinic.isError ? (
        <ErrorState
          message={messageForError(asApiError(clinic.error))}
          requestId={asApiError(clinic.error).requestId}
          onRetry={() => {
            void clinic.refetch();
          }}
        />
      ) : (
        <LoadingState label={t`Loading the audit log…`} />
      )}
    </PageLayout>
  );
}

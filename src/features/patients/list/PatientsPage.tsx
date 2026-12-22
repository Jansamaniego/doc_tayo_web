import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Button } from '@/design-system/components/button.tsx';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { Pagination } from '@/design-system/components/pagination.tsx';
import { EmptyState } from '@/design-system/components/state-views.tsx';
import { SearchField } from '@/design-system/components/text-fields.tsx';
import { RecordStatus } from '@/design-system/patterns/record-status.tsx';
import { useClinicTimeZone } from '@/features/staff/api/clinic-time-zone.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { AppButtonLink, AppLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';
import { FilterBar } from '@/design-system/patterns/filter-bar.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';

import { usePatients, type Patient } from '../api/patients.ts';
import { birthDateWithAge } from '../birth-date.ts';
import { patientListName } from '../patient-name.ts';
import { displayPhone } from '../phone-display.ts';

/** What the address keeps. Never the search text: it is personal data. */
export interface PatientsSearch {
  page?: number | undefined;
  pageSize?: number | undefined;
  includeArchived?: true | undefined;
}

/** The API refuses a longer `q`. */
const MAX_SEARCH_LENGTH = 100;

export function PatientsPage({
  search,
  onSearchChange,
}: {
  search: PatientsSearch;
  onSearchChange: (next: PatientsSearch) => void;
}) {
  const { t } = useLingui();
  usePageTitle(t`Patients`);
  const timeZone = useClinicTimeZone();
  const today = timeZone ? todayInZone({ timeZone }) : undefined;
  // The search text stays in memory: it is lost on reload, on purpose.
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const { page, pageSize, includeArchived } = search;
  const list = usePatients({ q, includeArchived, page, pageSize });
  const session = useSession();
  const mayManage = session.status === 'signed-in' && can(session.permissions, 'patients.manage');
  const register = mayManage && (
    <AppButtonLink href="/patients/new">{t`Register a patient`}</AppButtonLink>
  );

  // A new search or filter starts again at page 1.
  const withoutPage = (next: PatientsSearch): PatientsSearch => ({
    ...(next.pageSize !== undefined && { pageSize: next.pageSize }),
    ...(next.includeArchived && { includeArchived: true }),
  });

  const columns = [
    {
      id: 'name',
      header: t`Name`,
      cell: (row: Patient) => (
        <AppLink href={`/patients/${row.id}`}>{patientListName(row)}</AppLink>
      ),
    },
    {
      id: 'number',
      header: t`Patient number`,
      kind: 'code' as const,
      cell: (row: Patient) => row.patientNumber,
    },
    {
      id: 'born',
      header: t`Birth date`,
      cell: (row: Patient) =>
        row.birthDate === null
          ? t`Not recorded`
          : birthDateWithAge({ birthDate: row.birthDate, today }),
    },
    {
      id: 'phone',
      header: t`Phone`,
      kind: 'code' as const,
      cell: (row: Patient) => (row.phone ? displayPhone(row.phone) : ''),
    },
    ...(includeArchived
      ? [
          {
            id: 'status',
            header: t`Status`,
            kind: 'status' as const,
            cell: (row: Patient) => (
              <RecordStatus kind="patient" status={row.archivedAt ? 'archived' : 'active'} />
            ),
          },
        ]
      : []),
  ];

  const empty =
    q === '' ? (
      <EmptyState
        topic="people"
        title={t`No patients yet`}
        {...(register && { description: t`Register a patient to book their first visit.` })}
        action={register}
      />
    ) : (
      <EmptyState
        topic="search"
        title={t`No patients match “${q}”`}
        description={t`Check the spelling or try their number.`}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setText('');
                setQ('');
                onSearchChange(withoutPage(search));
              }}
            >
              {t`Clear search`}
            </Button>
            {register}
          </div>
        }
      />
    );

  return (
    <PageLayout width="content">
      <PageHeader title={t`Patients`} primaryAction={register || undefined} />
      <FilterBar
        label={t`Find a patient`}
        summary={
          list.data
            ? q === ''
              ? plural(list.data.meta.totalItems, { one: '# patient', other: '# patients' })
              : plural(list.data.meta.totalItems, {
                  one: '# patient found',
                  other: '# patients found',
                })
            : ''
        }
      >
        <div className="w-full md:w-96">
          <SearchField
            label={t`Search by name, patient number or phone`}
            value={text}
            onChange={setText}
            onSearch={(value) => {
              setQ(value.trim().slice(0, MAX_SEARCH_LENGTH));
              onSearchChange(withoutPage(search));
            }}
          />
        </div>
        <div className="self-end">
          <Checkbox
            label={t`Show archived`}
            checked={includeArchived === true}
            onCheckedChange={(checked) => {
              onSearchChange(
                withoutPage({ ...search, includeArchived: checked === true ? true : undefined }),
              );
            }}
          />
        </div>
      </FilterBar>

      <DataTable
        caption={t`Patients`}
        columns={columns}
        rows={list.data?.data ?? []}
        rowKey={(row) => row.id}
        loading={list.isPending ? t`Loading patients…` : undefined}
        empty={empty}
        error={
          list.isError
            ? {
                message: messageForError(asApiError(list.error)),
                requestId: asApiError(list.error).requestId,
                onRetry: () => {
                  void list.refetch();
                },
              }
            : undefined
        }
      />
      {list.data && (
        <Pagination
          meta={list.data.meta}
          onPageChange={(next) => {
            onSearchChange({ ...search, page: next });
          }}
          onPageSizeChange={(size) => {
            onSearchChange(withoutPage({ ...search, pageSize: size }));
          }}
        />
      )}
    </PageLayout>
  );
}

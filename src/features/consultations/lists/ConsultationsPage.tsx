import { useLingui } from '@lingui/react/macro';
import { useEffect, useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { DataTable } from '@/design-system/components/data-table.tsx';
import { Pagination } from '@/design-system/components/pagination.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';
import { FilterBar } from '@/design-system/patterns/filter-bar.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { EmptyState } from '@/design-system/components/state-views.tsx';
import { Tabs } from '@/design-system/components/tabs.tsx';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { patientFullName } from '@/features/patients/patient-name.ts';
import { useDirectory } from '@/features/practitioners/api/directory.ts';
import { AppLink } from '@/lib/app-link.tsx';
import { formatDate, formatTime } from '@/lib/datetime/index.ts';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { useEncounterList, type Encounter, type EncounterSummary } from '../api/encounters.ts';

/** The practitioner choice that sends no practitioner. */
const EVERYONE = 'all';
const PAGE_SIZE = 20;
const STATUSES = ['draft', 'finalized', 'voided'] as const;

/** What the address keeps; whatever is missing is the default. */
export interface ConsultationsSearch {
  /** Unsigned (drafts) when missing. */
  status?: 'finalized' | 'voided' | undefined;
  /** A membership id or `all`. Missing: the person's own if they are a practitioner, else `all`. */
  practitioner?: string | undefined;
  page?: number | undefined;
}

function List({
  status,
  practitionerId,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  status: Encounter['status'];
  /** undefined for every practitioner. */
  practitionerId: string | undefined;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const { t } = useLingui();
  const list = useEncounterList({
    status,
    practitionerMembershipId: practitionerId,
    page,
    pageSize,
  });
  // These rows name no branch: times are in the clinic's own zone.
  const clinic = useClinicProfile();
  const timeZone = clinic.data?.timezone;
  // A page that no longer exists (its last draft was signed): show the last one there is.
  const lastPage = list.data?.meta.totalPages;
  useEffect(() => {
    if (lastPage !== undefined && lastPage > 0 && page > lastPage) onPageChange(lastPage);
  }, [lastPage, page, onPageChange]);
  const words = {
    draft: {
      caption: t`Unsigned consultations`,
      empty: t`No unsigned consultations`,
      where: t`They appear here once a doctor starts one.`,
    },
    finalized: {
      caption: t`Signed consultations`,
      empty: t`No signed consultations`,
      where: undefined,
    },
    voided: {
      caption: t`Voided consultations`,
      empty: t`No voided consultations`,
      where: undefined,
    },
  }[status];
  const columns = [
    {
      id: 'patient',
      header: t`Patient`,
      cell: (row: EncounterSummary) => (
        <AppLink href={`/consultations/${row.id}`}>{patientFullName(row.patient)}</AppLink>
      ),
    },
    {
      id: 'number',
      header: t`Patient number`,
      kind: 'code' as const,
      cell: (row: EncounterSummary) => row.patient.patientNumber,
    },
    {
      id: 'started',
      header: t`Started`,
      kind: 'date' as const,
      cell: (row: EncounterSummary) => {
        if (!timeZone) return t`Time not available`;
        const date = formatDate({ iso: row.startedAt, timeZone, style: 'weekday' });
        const time = formatTime({ iso: row.startedAt, timeZone });
        return `${date}, ${time}`;
      },
    },
    {
      id: 'practitioner',
      header: t`Practitioner`,
      cell: (row: EncounterSummary) => row.practitioner.displayName,
    },
  ];
  const failed = [list, clinic].find((query) => query.isError && !query.data);
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption={words.caption}
        columns={columns}
        rows={list.data?.data ?? []}
        rowKey={(row) => row.id}
        loading={list.isPending || clinic.isPending ? t`Loading consultations…` : undefined}
        empty={
          <EmptyState
            topic="document"
            title={words.empty}
            {...(words.where && { description: words.where })}
          />
        }
        error={
          failed
            ? {
                message: messageForError(asApiError(failed.error)),
                requestId: asApiError(failed.error).requestId,
                onRetry: () => {
                  void failed.refetch();
                },
              }
            : undefined
        }
      />
      {list.data && (
        <Pagination
          meta={list.data.meta}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  );
}

/**
 * The clinic's consultations by status, for one practitioner or all (P10-26 to P10-29): drafts
 * first, so that none is left unsigned. The rows carry no clinical text, and reading them is not
 * logged.
 */
export function ConsultationsPage({
  search,
  onSearchChange,
}: {
  search: ConsultationsSearch;
  onSearchChange: (search: ConsultationsSearch) => void;
}) {
  const { t } = useLingui();
  usePageTitle(t`Consultations`);
  const session = useSession();
  const signedIn = session.status === 'signed-in';
  const mine = signedIn && session.practitionerProfileId ? session.membershipId : null;
  const mayChoose = signedIn && can(session.permissions, 'directory.read');
  const directory = useDirectory({ practitionersOnly: true, enabled: mayChoose });
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  // Without the directory there is no picker, so the address cannot choose either.
  const chosen = (mayChoose ? search.practitioner : undefined) ?? mine ?? EVERYONE;
  const status = search.status ?? 'draft';
  const options = (directory.data ?? [])
    .filter((entry) => entry.practitioner?.isActive)
    .map((entry) => ({
      value: entry.membershipId,
      label: entry.practitioner?.displayName ?? entry.fullName,
    }));
  // The choice is always on offer (still loading, or no longer active): the picker must not show
  // another name than the list is for.
  if (chosen !== EVERYONE && !options.some((option) => option.value === chosen)) {
    const entry = directory.data?.find((item) => item.membershipId === chosen);
    options.push({
      value: chosen,
      label: entry?.practitioner?.displayName ?? t`Chosen practitioner`,
    });
  }
  /** The address without the page: a new list starts at its first one. */
  const kept = (): ConsultationsSearch => ({
    ...(search.status && { status: search.status }),
    ...(search.practitioner && { practitioner: search.practitioner }),
  });
  const goTo = (page: number) => {
    onSearchChange({ ...kept(), ...(page > 1 && { page }) });
  };

  return (
    <PageLayout width="content">
      <PageHeader
        title={t`Consultations`}
        lead={t`Open one to read it, or to finish and sign an unsigned one.`}
      />
      {mayChoose && (
        <FilterBar label={t`Choose what to show`}>
          <div className="w-full md:w-80">
            <SelectField
              label={t`Practitioner`}
              name="practitioner"
              value={chosen}
              onChange={(practitioner) => {
                onSearchChange({ ...(search.status && { status: search.status }), practitioner });
              }}
              options={[{ value: EVERYONE, label: t`All practitioners` }, ...options]}
            />
          </div>
        </FilterBar>
      )}
      <Tabs
        label={t`Which consultations`}
        value={status}
        onValueChange={(value) => {
          onSearchChange({
            ...(search.practitioner && { practitioner: search.practitioner }),
            ...((value === 'finalized' || value === 'voided') && { status: value }),
          });
        }}
        tabs={STATUSES.map((value) => ({
          value,
          label: { draft: t`Unsigned`, finalized: t`Signed`, voided: t`Voided` }[value],
          content: (
            <List
              status={value}
              practitionerId={chosen === EVERYONE ? undefined : chosen}
              page={search.page ?? 1}
              pageSize={pageSize}
              onPageChange={goTo}
              onPageSizeChange={(size) => {
                setPageSize(size);
                goTo(1);
              }}
            />
          ),
        }))}
      />
    </PageLayout>
  );
}

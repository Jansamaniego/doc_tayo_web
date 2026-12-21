import { useLingui } from '@lingui/react/macro';
import { useId, type ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { ErrorState, LoadingState } from '@/design-system/components/state-views.tsx';
import { DetailRow } from '@/design-system/patterns/detail-row.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { branchTimeZone, useBranches } from '@/features/clinic/api/branches.ts';
import { useClinicTimeZone } from '@/features/staff/api/clinic-time-zone.ts';
import { maySetUpPrescriptions } from '@/features/prescriptions/settings/settings-access.ts';
import { AppButtonLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { useDirectory } from '../api/directory.ts';
import { usePractitioner, type Practitioner } from '../api/practitioners.ts';
import { usePractitionerActions } from './use-practitioner-actions.tsx';
import {
  BackToPractitioners,
  isPractitionerNotFound,
  PractitionerNotFound,
} from './PractitionerNotFound.tsx';
import { WeeklySchedule } from './WeeklySchedule.tsx';
import { WorkingHours } from './WorkingHours.tsx';

/** The most the API gives at once: more branches than this is not a clinic this app serves. */
const ALL_BRANCHES = 100;

function Section({
  title,
  action,
  children,
}: {
  title: string;
  /** The card's own action, beside its title. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-lg border border-divider bg-surface p-card md:p-card-wide"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Profile({ practitioner }: { practitioner: Practitioner }) {
  const { t } = useLingui();
  usePageTitle(practitioner.displayName);
  const session = useSession();
  const mayManage =
    session.status === 'signed-in' && can(session.permissions, 'practitioners.manage');
  const mayPrescribe =
    session.status === 'signed-in' &&
    maySetUpPrescriptions({
      permissions: session.permissions,
      ownProfileId: session.practitionerProfileId,
      profileId: practitioner.id,
    });
  const clinicZone = useClinicTimeZone();
  // Inactive branches too: an old schedule may still name one.
  const branches = useBranches({ status: 'all', pageSize: ALL_BRANCHES });
  const directory = useDirectory();
  const person = directory.data?.find((entry) => entry.membershipId === practitioner.membershipId);
  const notRecorded = t`Not recorded`;
  const all = branches.data?.data ?? [];

  const branchLabel = (branchId: string): string => {
    const branch = all.find((item) => item.id === branchId);
    if (!branch) return branches.isPending ? '…' : t`Unknown branch`;
    const ownZone = branch.timezone !== null && branch.timezone !== clinicZone;
    return ownZone ? `${branch.name} (${branch.timezone ?? ''})` : branch.name;
  };

  // The branches the schedule names; with no schedule, every active branch.
  const scheduled = new Set(practitioner.schedule.map((block) => block.branchId));
  const offered = all.filter((branch) =>
    scheduled.size > 0 ? scheduled.has(branch.id) : branch.isActive,
  );

  const own = session.status === 'signed-in' && session.practitionerProfileId === practitioner.id;
  const actions = usePractitionerActions(practitioner);

  return (
    <PageLayout width="reading">
      <PageHeader
        // My schedule is a page of its own: no way back to a list the person did not come from.
        {...(!own && { back: <BackToPractitioners /> })}
        title={practitioner.displayName}
        primaryAction={mayManage ? actions.primary : undefined}
        moreActions={mayManage ? actions.more : []}
      />
      {!practitioner.isActive && (
        <Alert variant="warning">{t`This practitioner is inactive.`}</Alert>
      )}
      {mayManage && actions.panel}

      <Section
        title={t`Weekly schedule`}
        action={
          mayManage && (
            <AppButtonLink href={`/practitioners/${practitioner.id}/schedule`} variant="secondary">
              {t`Edit weekly schedule`}
            </AppButtonLink>
          )
        }
      >
        <WeeklySchedule schedule={practitioner.schedule} branchLabel={branchLabel} />
      </Section>

      <Section title={t`Details`}>
        <dl className="flex flex-col gap-3">
          <DetailRow label={t`Specialization`}>
            {practitioner.specialization ?? notRecorded}
          </DetailRow>
          <DetailRow label={t`PRC license number`}>
            <span className="num">{practitioner.prcLicenseNumber ?? notRecorded}</span>
          </DetailRow>
          <DetailRow label={t`PTR number`}>
            <span className="num">{practitioner.ptrNumber ?? notRecorded}</span>
          </DetailRow>
          <DetailRow label={t`Staff member`}>
            {person
              ? [person.fullName, person.jobTitle].filter(Boolean).join(' · ')
              : directory.data
                ? t`Not active staff at the moment`
                : ''}
          </DetailRow>
        </dl>
      </Section>

      {mayPrescribe && (
        <Section
          title={t`Prescription settings`}
          action={
            <AppButtonLink
              href={`/practitioners/${practitioner.id}/prescriptions`}
              variant="secondary"
            >
              {t`Prescription settings`}
            </AppButtonLink>
          }
        >
          <p className="text-ink-secondary">
            {t`What prints on this doctor’s prescriptions: the letterhead and the numbers.`}
          </p>
        </Section>
      )}

      <Section title={t`Working hours on a day`}>
        {branches.isError ? (
          <ErrorState
            message={messageForError(asApiError(branches.error))}
            requestId={asApiError(branches.error).requestId}
            onRetry={() => {
              void branches.refetch();
            }}
          />
        ) : branches.data && clinicZone ? (
          <WorkingHours
            profileId={practitioner.id}
            isActive={practitioner.isActive}
            branches={offered.map((branch) => ({
              id: branch.id,
              name: branch.name,
              timeZone: branchTimeZone({ branch, clinicZone }),
            }))}
          />
        ) : (
          <LoadingState label={t`Loading the hours…`} />
        )}
      </Section>
    </PageLayout>
  );
}

export function PractitionerPage({ profileId }: { profileId: string }) {
  const { t } = useLingui();
  const practitioner = usePractitioner(profileId);

  if (practitioner.isPending) return <LoadingState label={t`Loading the practitioner…`} />;
  if (practitioner.isError) {
    const error = asApiError(practitioner.error);
    if (isPractitionerNotFound(error)) return <PractitionerNotFound />;
    return (
      <ErrorState
        message={messageForError(error)}
        requestId={error.requestId}
        onRetry={() => {
          void practitioner.refetch();
        }}
      />
    );
  }
  return <Profile practitioner={practitioner.data} />;
}

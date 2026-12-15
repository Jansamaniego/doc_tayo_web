import { useLingui } from '@lingui/react/macro';

import { useSession } from '@/api/session/session-store.ts';
import { branchTimeZone, type Branch } from '@/features/clinic/api/branches.ts';
import { useDirectory } from '@/features/practitioners/api/directory.ts';
import { usePractitioner } from '@/features/practitioners/api/practitioners.ts';
import { todayInZone } from '@/lib/datetime/index.ts';
import { can } from '@/lib/permissions.ts';
import { readPreference } from '@/lib/preferences.ts';
import { useNow } from '@/lib/use-now.ts';

import type { DayTab } from '../day/day-search.ts';

/** What each tab asks the API for; `all` asks for no status. */
const STATUSES: Record<DayTab | 'active', string | undefined> = {
  active: 'scheduled,checked_in',
  checked_in: 'checked_in',
  all: undefined,
  closed: 'cancelled,no_show',
};

/**
 * What the day and week views share: the branch shown, its zone and today, the practitioners to filter
 * by ("My appointments" included) and the status tab (P9-5 to P9-7).
 */
export function useViewChoice({
  search,
  branches,
  clinicZone,
}: {
  search: {
    branch?: string | undefined;
    practitioner?: string | undefined;
    status?: DayTab | undefined;
  };
  branches: [Branch, ...Branch[]];
  clinicZone: string;
}) {
  const { t } = useLingui();
  const session = useSession();
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  const mayReadDirectory = can(permissions, 'directory.read');
  const signedIn = session.status === 'signed-in' && mayReadDirectory ? session : undefined;
  // "My appointments" needs only my membership (GET /me); my profile orders the branches.
  const myMembershipId =
    signedIn?.practitionerProfileId && signedIn.membershipId ? signedIn.membershipId : undefined;
  const mine = usePractitioner(signedIn?.practitionerProfileId ?? '').data;
  const directory = useDirectory({ practitionersOnly: true, enabled: mayReadDirectory });
  const choices = (directory.data ?? []).flatMap((entry) =>
    entry.practitioner
      ? [{ value: entry.membershipId, label: entry.practitioner.displayName }]
      : [],
  );

  const remembered = readPreference('lastBranchId');
  const branch =
    branches.find((item) => item.id === search.branch) ??
    branches.find((item) => item.id === remembered) ??
    branches[0];
  const timeZone = branchTimeZone({ branch, clinicZone });
  const today = todayInZone({ timeZone, now: useNow() });
  const tab = search.status ?? 'active';

  // A practitioner who works at several branches finds theirs first.
  const myBranches = new Set(mine?.schedule.map((block) => block.branchId));
  const offered =
    myBranches.size > 1
      ? [...branches].sort((a, b) => Number(myBranches.has(b.id)) - Number(myBranches.has(a.id)))
      : branches;

  const tabLabels: Record<DayTab | 'active', string> = {
    active: t`Active`,
    checked_in: t`Checked in`,
    all: t`All`,
    closed: t`Cancelled and no-show`,
  };
  const chosenName = search.practitioner
    ? (choices.find((choice) => choice.value === search.practitioner)?.label ?? t`one practitioner`)
    : undefined;

  return {
    permissions,
    branch,
    /** The active branches, in the order the picker offers them. */
    offered,
    timeZone,
    today,
    tab,
    tabLabels,
    status: STATUSES[tab],
    /** What narrows the list, in words; none when everything is shown. */
    filterNames:
      tab === 'all' && !chosenName ? [] : [tabLabels[tab], ...(chosenName ? [chosenName] : [])],
    mayReadDirectory,
    myMembershipId,
    practitioners: { choices, isLoaded: directory.isSuccess },
  };
}

export type ViewChoice = ReturnType<typeof useViewChoice>;

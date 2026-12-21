import { useLingui } from '@lingui/react/macro';

import { useSession } from '@/api/session/session-store.ts';
import { LinkTabs } from '@/design-system/components/tabs.tsx';
import { renderRouterLink } from '@/lib/app-link.tsx';
import { can } from '@/lib/permissions.ts';

/**
 * The Profile / Branches / Services tabs: plain links to routes, so Back, reload and shared links
 * work. Services needs `services.read`.
 */
export function ClinicTabs({ current }: { current: 'profile' | 'branches' | 'services' }) {
  const { t } = useLingui();
  const session = useSession();
  const maySeeServices =
    session.status === 'signed-in' && can(session.permissions, 'services.read');
  const tabs = [
    { id: 'profile' as const, label: t`Profile`, href: '/clinic' },
    { id: 'branches' as const, label: t`Branches`, href: '/clinic/branches' },
    ...(maySeeServices
      ? [{ id: 'services' as const, label: t`Services`, href: '/clinic/services' }]
      : []),
  ];
  return (
    <LinkTabs
      label={t`Clinic sections`}
      items={tabs}
      current={current}
      renderLink={renderRouterLink}
    />
  );
}

import { useLingui } from '@lingui/react/macro';

import { LinkTabs } from '@/design-system/components/tabs.tsx';
import { renderRouterLink } from '@/lib/app-link.tsx';

/** The Staff / Invitations tabs: plain links to two routes, so Back, reload and shared links work. */
export function StaffTabs({ current }: { current: 'staff' | 'invitations' }) {
  const { t } = useLingui();
  const tabs = [
    { id: 'staff' as const, label: t`Staff`, href: '/staff' },
    { id: 'invitations' as const, label: t`Invitations`, href: '/staff/invitations' },
  ];
  return (
    <LinkTabs
      label={t`Staff sections`}
      items={tabs}
      current={current}
      renderLink={renderRouterLink}
    />
  );
}

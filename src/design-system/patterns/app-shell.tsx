import { useLingui } from '@lingui/react/macro';
import { Ellipsis, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import type { RenderLinkProps } from '@/design-system/components/link.tsx';
import { Sheet } from '@/design-system/components/sheet.tsx';
import { useMediaQuery } from '@/design-system/components/use-media-query.ts';
import { cn } from '@/lib/cn.ts';
import { can } from '@/lib/permissions.ts';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  href: string;
  /** Permission key from GET /me. Without it the item is shown to everyone. */
  requires?: string;
  /** The side bar lists grouped items under this name ("Clinical"); ungrouped items come first. */
  group?: string;
}

export interface AppShellProps {
  items: NavItem[];
  /** The person's permissions in the active clinic (GET /me). Items they cannot use are hidden. */
  permissions: readonly string[];
  currentId: string;
  /** `auto` follows the screen: desktop from lg, tablet from md, otherwise mobile. */
  layout?: 'auto' | 'desktop' | 'tablet' | 'mobile';
  /** The product name at the top of the side bar. */
  brand?: ReactNode;
  clinic: ReactNode;
  user: ReactNode;
  children: ReactNode;
  /** Lets the app render links through its router. */
  renderLink?: (props: RenderLinkProps) => ReactNode;
  /** A remembered choice; `null` or left out follows the screen (narrow on a tablet). */
  sidebarCollapsed?: boolean | null;
  onSidebarCollapsedChange?: (collapsed: boolean) => void;
}

// Four tabs at most on a phone, so every label fits on one line at 320 px.
const MAX_TABS = 4;

const defaultLink = ({ href, className, children, current }: RenderLinkProps): ReactNode => (
  <a href={href} className={className} aria-current={current ? 'page' : undefined}>
    {children}
  </a>
);

type Variant = 'side' | 'narrow' | 'menu' | 'tab';

const LINK: Record<Variant, { base: string; label: string; current: string; idle: string }> = {
  side: {
    base: 'flex min-h-target items-center gap-3 rounded-md border-l-4 px-4 no-underline',
    label: '',
    current: 'border-primary bg-selected font-bold',
    idle: 'border-transparent hover:bg-hover',
  },
  // Collapsed side bar: the icon over a short label, never the icon alone.
  narrow: {
    base: 'flex min-h-target flex-col items-center justify-center gap-1 rounded-md border-l-4 px-1 py-2 no-underline',
    label: 'text-small whitespace-nowrap',
    current: 'border-primary bg-selected font-bold',
    idle: 'border-transparent hover:bg-hover',
  },
  menu: {
    base: 'flex min-h-target items-center gap-3 rounded-md border-l-4 px-4 no-underline',
    label: '',
    current: 'border-primary bg-selected font-bold',
    idle: 'border-transparent hover:bg-hover',
  },
  tab: {
    base: 'flex min-h-target flex-col items-center justify-center gap-1 border-t-4 px-2 text-small no-underline',
    label: 'whitespace-nowrap',
    current: 'border-primary bg-selected font-bold',
    idle: 'border-transparent hover:bg-hover',
  },
};

function NavLinks({
  items,
  currentId,
  variant,
  renderLink,
}: {
  items: NavItem[];
  currentId: string;
  variant: Variant;
  renderLink: NonNullable<AppShellProps['renderLink']>;
}) {
  const styles = LINK[variant];
  return (
    <>
      {items.map((item) => {
        const current = item.id === currentId;
        return (
          <li key={item.id} className={variant === 'tab' ? 'flex-auto' : undefined}>
            {renderLink({
              href: item.href,
              current,
              className: cn(styles.base, current ? styles.current : styles.idle),
              children: (
                <>
                  <span aria-hidden="true" className="inline-flex [&>svg]:size-6">
                    {item.icon}
                  </span>
                  <span className={styles.label || undefined}>{item.label}</span>
                </>
              ),
            })}
          </li>
        );
      })}
    </>
  );
}

/** Ungrouped items first, then each group in the order it first appears. */
function grouped(items: NavItem[]): { group: string | undefined; items: NavItem[] }[] {
  const sections: { group: string | undefined; items: NavItem[] }[] = [];
  const ungrouped = items.filter((item) => item.group === undefined);
  if (ungrouped.length > 0) sections.push({ group: undefined, items: ungrouped });
  for (const item of items) {
    if (item.group === undefined) continue;
    const section = sections.find((entry) => entry.group === item.group);
    if (section) section.items.push(item);
    else sections.push({ group: item.group, items: [item] });
  }
  return sections;
}

function SideNav({
  items,
  currentId,
  collapsed,
  renderLink,
}: {
  items: NavItem[];
  currentId: string;
  collapsed: boolean;
  renderLink: NonNullable<AppShellProps['renderLink']>;
}) {
  const { t } = useLingui();
  const baseId = useId();
  const variant = collapsed ? 'narrow' : 'side';
  return (
    <nav aria-label={t`Main`} className="flex flex-col gap-4">
      {grouped(items).map((section, index) => {
        const headingId = `${baseId}-${String(index)}`;
        return (
          <div key={section.group ?? ''} className="flex flex-col gap-1">
            {section.group !== undefined && (
              <p
                id={headingId}
                className={cn(
                  'px-4 text-small font-semibold text-ink-muted',
                  collapsed && 'sr-only',
                )}
              >
                {section.group}
              </p>
            )}
            {collapsed && section.group !== undefined && (
              <hr aria-hidden="true" className="mx-2 border-divider" />
            )}
            <ul
              className="flex flex-col gap-1"
              aria-labelledby={section.group !== undefined ? headingId : undefined}
            >
              <NavLinks
                items={section.items}
                currentId={currentId}
                variant={variant}
                renderLink={renderLink}
              />
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/**
 * The frame around every signed-in page: a side bar from the tablet width (narrow and labelled on a
 * tablet, open on a desktop, and either can be switched), a bottom tab bar on a phone. Items the
 * person cannot use are hidden, from their permission keys.
 */
export function AppShell({
  items,
  permissions,
  currentId,
  layout = 'auto',
  brand,
  clinic,
  user,
  children,
  renderLink = defaultLink,
  sidebarCollapsed = null,
  onSidebarCollapsedChange,
}: AppShellProps) {
  const { t } = useLingui();
  const isDesktop = useMediaQuery('(min-width: 64em)');
  const isTablet = useMediaQuery('(min-width: 48em)');
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedChoice, setCollapsedChoice] = useState<boolean | null>(sidebarCollapsed);
  const mode =
    layout === 'auto' ? (isDesktop ? 'desktop' : isTablet ? 'tablet' : 'mobile') : layout;
  const collapsed = collapsedChoice ?? mode === 'tablet';

  // In group order everywhere, so the phone's tabs and "More" list match the side bar.
  const visible = grouped(items.filter((item) => can(permissions, item.requires))).flatMap(
    (section) => section.items,
  );
  const crowded = visible.length > MAX_TABS;
  const tabs = crowded ? visible.slice(0, MAX_TABS - 1) : visible;
  const overflow = crowded ? visible.slice(MAX_TABS - 1) : [];

  function toggle(): void {
    setCollapsedChoice(!collapsed);
    onSidebarCollapsedChange?.(!collapsed);
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  // One tree for every width: only the navigation around the page differs. The page stays at the same
  // place in it, so turning a tablet never rebuilds the page (and empties a half-typed form).
  return (
    <div
      className={cn(
        'flex min-h-screen bg-page print:block print:min-h-0',
        mode === 'mobile' && 'flex-col',
      )}
    >
      {mode !== 'mobile' && (
        <aside
          data-collapsed={collapsed ? 'true' : 'false'}
          className={cn(
            'sticky top-0 flex h-screen shrink-0 flex-col overflow-y-auto border-r border-divider bg-surface transition-[width] duration-(--duration-base) print:hidden',
            collapsed ? 'w-32' : 'w-64',
          )}
        >
          <div
            className={cn(
              'flex h-14 shrink-0 items-center border-b border-divider font-bold text-primary',
              collapsed ? 'justify-center px-2' : 'px-4',
            )}
          >
            {brand}
          </div>
          <div className="flex flex-1 flex-col justify-between gap-4 p-3">
            <SideNav
              items={visible}
              currentId={currentId}
              collapsed={collapsed}
              renderLink={renderLink}
            />
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={toggle}
              className={cn(
                'flex min-h-target items-center gap-3 rounded-md px-4 text-ink-secondary hover:bg-hover',
                collapsed && 'flex-col justify-center gap-1 px-1 py-2 text-small',
              )}
            >
              <ToggleIcon aria-hidden="true" className="size-6 shrink-0" />
              <span className="whitespace-nowrap">
                {collapsed ? t`Expand menu` : t`Collapse menu`}
              </span>
            </button>
          </div>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 flex-nowrap items-center justify-between gap-3 border-b border-divider bg-surface px-4 print:hidden">
          <div className="flex min-w-0 items-center gap-3">{clinic}</div>
          <div className="flex min-w-0 shrink-0 items-center">{user}</div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'mx-auto w-full max-w-content flex-1 px-page-x py-page-y outline-none md:px-page-x-wide md:py-page-y-wide print:max-w-none print:p-0 print:pb-0',
            mode === 'mobile' && 'pb-28',
          )}
        >
          {children}
        </main>
      </div>
      {mode === 'mobile' && (
        <>
          <nav
            aria-label={t`Main`}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface print:hidden"
          >
            <ul className="flex">
              <NavLinks items={tabs} currentId={currentId} variant="tab" renderLink={renderLink} />
              {crowded && (
                <li className="flex-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(true);
                    }}
                    className="flex min-h-target w-full flex-col items-center justify-center gap-1 border-t-4 border-transparent px-2 text-small hover:bg-hover"
                  >
                    <Ellipsis aria-hidden="true" className="size-6" />
                    <span className="whitespace-nowrap">{t`More`}</span>
                  </button>
                </li>
              )}
            </ul>
          </nav>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen} title={t`More`}>
            <ul className="flex flex-col gap-1">
              <NavLinks
                items={overflow}
                currentId={currentId}
                variant="menu"
                renderLink={renderLink}
              />
            </ul>
          </Sheet>
        </>
      )}
    </div>
  );
}

import { useLingui } from '@lingui/react/macro';
import { Outlet, useRouter, useRouterState } from '@tanstack/react-router';
import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  Stethoscope,
  ContactRound,
  Building2,
  Hospital,
  House,
  LayoutDashboard,
  ScrollText,
  Users,
  UsersRound,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { isApiError, networkError, type ApiError } from '@/api/errors.ts';
import { activeMembership, useSession } from '@/api/session/session-store.ts';
import { Alert } from '@/design-system/components/alert.tsx';
import { ConfirmDialog } from '@/design-system/components/confirm-dialog.tsx';
import { AppShell, type NavItem } from '@/design-system/patterns/app-shell.tsx';
import { ClinicSwitcher } from '@/design-system/patterns/clinic-switcher.tsx';
import { UserMenu } from '@/design-system/patterns/user-menu.tsx';
import { useSessionController } from '@/features/auth/session-context.tsx';
import { isLanguage, useLanguageChoice } from '@/features/language/useLanguageChoice.ts';
import { renderRouterLink } from '@/lib/app-link.tsx';
import { InShell } from '@/lib/in-shell.ts';
import { readPreference, writePreference } from '@/lib/preferences.ts';

// A brand name is not translated.
const PRODUCT_NAME = 'DocTayo';

/**
 * The frame around every page inside a clinic: navigation, the clinic, and the person's menu. It shows
 * the matched page, or `children` when a page outside the route tree (not found) asks for the frame.
 */
export function AuthenticatedShell({ children }: { children?: ReactNode }) {
  const { t } = useLingui();
  const session = useSession();
  const controller = useSessionController();
  const languageChoice = useLanguageChoice();
  const router = useRouter();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [confirmingSignOutAll, setConfirmingSignOutAll] = useState(false);
  const [switchFailure, setSwitchFailure] = useState<ApiError | undefined>();

  if (session.status !== 'signed-in') return null;
  const membership = activeMembership(session);

  const isAdmin = session.platformRole === 'platform_admin';
  // Clinic pages (only with a clinic chosen) first, then the platform tabs. Home, Staff and Clinic
  // so far; each later phase adds its items here, with the permission key that shows it.
  const items: NavItem[] = [
    ...(membership
      ? [
          {
            id: 'home',
            label: t`Home`,
            icon: <House aria-hidden="true" className="size-6" />,
            href: '/',
          },
          {
            id: 'appointments',
            group: t`Clinical`,
            label: t`Appointments`,
            icon: <CalendarDays aria-hidden="true" className="size-6" />,
            href: '/appointments',
            requires: 'appointments.read',
          },
          {
            id: 'consultations',
            group: t`Clinical`,
            label: t`Consultations`,
            icon: <ClipboardList aria-hidden="true" className="size-6" />,
            href: '/consultations',
            requires: 'encounters.read',
          },
          {
            id: 'patients',
            group: t`Clinical`,
            label: t`Patients`,
            icon: <ContactRound aria-hidden="true" className="size-6" />,
            href: '/patients',
            requires: 'patients.read',
          },
          {
            id: 'practitioners',
            group: t`Management`,
            label: t`Practitioners`,
            icon: <Stethoscope aria-hidden="true" className="size-6" />,
            href: '/practitioners',
            requires: 'directory.read',
          },
          // Shown by who the person is, not by a permission (plan.md §5.5): the signed-in
          // practitioner's own page.
          ...(session.practitionerProfileId
            ? [
                {
                  id: 'my-schedule',
                  group: t`Clinical`,
                  label: t`My schedule`,
                  icon: <CalendarClock aria-hidden="true" className="size-6" />,
                  href: `/practitioners/${session.practitionerProfileId}`,
                  requires: 'directory.read',
                },
              ]
            : []),
          {
            id: 'staff',
            group: t`Management`,
            label: t`Staff`,
            icon: <UsersRound aria-hidden="true" className="size-6" />,
            href: '/staff',
            requires: 'members.read',
          },
          {
            id: 'reports',
            group: t`Insights`,
            label: t`Reports`,
            icon: <ChartColumn aria-hidden="true" className="size-6" />,
            href: '/reports',
            requires: 'reports.read',
          },
          {
            id: 'audit-log',
            group: t`Insights`,
            label: t`Audit log`,
            icon: <ScrollText aria-hidden="true" className="size-6" />,
            href: '/audit-log',
            requires: 'audit.read',
          },
          {
            id: 'clinic',
            group: t`Management`,
            label: t`Clinic`,
            icon: <Hospital aria-hidden="true" className="size-6" />,
            href: '/clinic',
            requires: 'tenant.read',
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'admin-overview',
            group: t`Platform`,
            label: t`Overview`,
            icon: <LayoutDashboard aria-hidden="true" className="size-6" />,
            href: '/admin',
          },
          {
            id: 'admin-clinics',
            group: t`Platform`,
            label: t`Clinics`,
            icon: <Building2 aria-hidden="true" className="size-6" />,
            href: '/admin/clinics',
          },
          {
            id: 'admin-users',
            group: t`Platform`,
            label: t`Users`,
            icon: <Users aria-hidden="true" className="size-6" />,
            href: '/admin/users',
          },
        ]
      : []),
  ];
  const currentId = pathname.startsWith('/admin/users')
    ? 'admin-users'
    : pathname.startsWith('/admin/clinics')
      ? 'admin-clinics'
      : pathname.startsWith('/admin')
        ? 'admin-overview'
        : pathname.startsWith('/audit-log')
          ? 'audit-log'
          : pathname.startsWith('/reports')
            ? 'reports'
            : pathname.startsWith('/consultations')
              ? 'consultations'
              : pathname.startsWith('/appointments')
                ? 'appointments'
                : pathname.startsWith('/patients')
                  ? 'patients'
                  : session.practitionerProfileId &&
                      pathname === `/practitioners/${session.practitionerProfileId}`
                    ? 'my-schedule'
                    : pathname.startsWith('/practitioners')
                      ? 'practitioners'
                      : pathname.startsWith('/staff')
                        ? 'staff'
                        : pathname.startsWith('/clinic')
                          ? 'clinic'
                          : pathname === '/'
                            ? 'home'
                            : '';

  return (
    <AppShell
      items={items}
      permissions={session.permissions}
      currentId={currentId}
      renderLink={renderRouterLink}
      brand={PRODUCT_NAME}
      sidebarCollapsed={readPreference('sidebarCollapsed')}
      onSidebarCollapsedChange={(collapsed) => {
        writePreference('sidebarCollapsed', collapsed);
      }}
      clinic={
        membership ? (
          <ClinicSwitcher
            clinics={session.memberships
              .filter((m) => m.membershipStatus === 'active')
              .map((m) => ({ id: m.tenantId, name: m.tenantName, status: m.tenantStatus }))}
            currentId={membership.tenantId}
            onSelect={(tenantId) => {
              setSwitchFailure(undefined);
              controller.switchClinic(tenantId).catch((error: unknown) => {
                setSwitchFailure(isApiError(error) ? error : networkError(error));
              });
            }}
          />
        ) : (
          <span className="font-bold">{PRODUCT_NAME}</span>
        )
      }
      user={
        <UserMenu
          name={session.user.fullName}
          userId={session.user.id}
          onAccount={() => {
            void router.navigate({ to: '/account' });
          }}
          onSignOut={() => {
            void controller.signOut();
          }}
          onSignOutEverywhere={() => {
            setConfirmingSignOutAll(true);
          }}
          {...(languageChoice && {
            language: {
              label: languageChoice.label,
              value: languageChoice.value,
              options: languageChoice.options,
              onChange: (value: string) => {
                if (isLanguage(value)) languageChoice.choose(value);
              },
            },
          })}
        />
      }
    >
      {switchFailure && (
        <div className="mb-6">
          <Alert variant="danger">{messageForError(switchFailure)}</Alert>
        </div>
      )}
      <InShell.Provider value>{children ?? <Outlet />}</InShell.Provider>
      <ConfirmDialog
        open={confirmingSignOutAll}
        onOpenChange={setConfirmingSignOutAll}
        title={t`Sign out on all devices?`}
        description={t`Every computer, phone and browser where you are signed in will be signed out.`}
        confirmLabel={t`Sign out everywhere`}
        destructive={false}
        onConfirm={() => {
          void controller.signOutEverywhere();
        }}
      />
    </AppShell>
  );
}

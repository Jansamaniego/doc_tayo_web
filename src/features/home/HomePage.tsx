import { useLingui } from '@lingui/react/macro';

import { useSession } from '@/api/session/session-store.ts';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { useClinicProfile } from '@/features/clinic/api/tenant.ts';
import { AppButtonLink, AppLink } from '@/lib/app-link.tsx';
import { todayInZone, toClinicDateTime } from '@/lib/datetime/index.ts';
import { formatPlainDate } from '@/lib/datetime/plain-date.ts';
import { can } from '@/lib/permissions.ts';
import { useNow } from '@/lib/use-now.ts';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { TodayOverview } from './TodayOverview.tsx';

export interface HomePageProps {
  fullName: string;
  clinicName: string;
}

// There is no preferred-name field (plans/17-ui-revamp.md Q5): greet by the first word that is not a title.
const TITLES = new Set(['dr', 'dra', 'mr', 'ms', 'mrs']);

function firstName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return words.find((word) => !TITLES.has(word.toLowerCase().replace(/\.$/, ''))) ?? fullName;
}

/** The first screen after sign-in: a greeting, who is next, today in figures and the way in. */
export function HomePage({ fullName, clinicName }: HomePageProps) {
  const { t } = useLingui();
  usePageTitle(t`Home · ${clinicName}`);
  const session = useSession();
  const permissions = session.status === 'signed-in' ? session.permissions : [];
  const clinic = useClinicProfile();
  const now = useNow();
  const zone = clinic.data?.timezone;
  const name = firstName(fullName);

  function greeting(timeZone: string | undefined): string {
    if (!timeZone) return t`Hello, ${name}.`;
    const hour = Number(toClinicDateTime({ iso: now.toISOString(), timeZone }).time.slice(0, 2));
    if (hour < 12) return t`Good morning, ${name}.`;
    if (hour < 18) return t`Good afternoon, ${name}.`;
    return t`Good evening, ${name}.`;
  }

  const actions = [
    can(permissions, 'appointments.manage') && {
      href: '/appointments/new',
      label: t`Book an appointment`,
    },
    can(permissions, 'patients.manage') && { href: '/patients/new', label: t`Register a patient` },
    can(permissions, 'patients.read') && { href: '/patients', label: t`Find a patient` },
  ].filter((action) => action !== false);

  const steps = [
    can(permissions, 'tenant.settings.manage') && {
      href: '/clinic',
      title: t`Check your clinic details`,
      text: t`Make sure the name and time zone are right.`,
    },
    can(permissions, 'branches.manage') && {
      href: '/clinic/branches',
      title: t`Add your branches`,
      text: t`Each place where you see patients is a branch.`,
    },
    can(permissions, 'members.invite') && {
      href: '/staff/invitations',
      title: t`Invite your team`,
      text: t`Doctors and front-desk staff each get their own sign-in.`,
    },
  ].filter((step) => step !== false);

  return (
    <PageLayout width="content">
      <section className="flex flex-col gap-2 rounded-lg bg-surface-tint-green p-card md:p-card-wide">
        <h1>{greeting(zone)}</h1>
        <p className="text-body-lg text-ink-secondary">
          {zone && (
            <>
              <span className="whitespace-nowrap">
                {formatPlainDate({ date: todayInZone({ timeZone: zone, now }), style: 'weekday' })}
              </span>
              {' · '}
            </>
          )}
          {clinicName}
        </p>
      </section>

      {zone && can(permissions, 'appointments.read') && <TodayOverview clinicZone={zone} />}

      {actions.length > 0 && (
        <section aria-labelledby="quick-actions-heading" className="flex flex-col gap-3">
          <h2 id="quick-actions-heading" className="text-h3">{t`Quick actions`}</h2>
          <div className="flex flex-wrap gap-3">
            {actions.map((action, index) => (
              <AppButtonLink
                key={action.href}
                href={action.href}
                variant={index === 0 ? 'primary' : 'secondary'}
              >
                {action.label}
              </AppButtonLink>
            ))}
          </div>
        </section>
      )}

      {steps.length > 0 && (
        <section aria-labelledby="getting-started-heading" className="flex flex-col gap-3">
          <h2 id="getting-started-heading" className="text-h3">{t`Getting started`}</h2>
          <ol aria-label={t`Getting started`} className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li
                key={step.href}
                className="flex items-start gap-4 rounded-lg border border-divider bg-surface p-card md:p-card-wide"
              >
                <span
                  aria-hidden="true"
                  className="num flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-green font-bold text-on-accent-green"
                >
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <AppLink href={step.href} className="text-body-lg font-bold">
                    {step.title}
                  </AppLink>
                  <p className="text-ink-secondary">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </PageLayout>
  );
}

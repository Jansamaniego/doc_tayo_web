import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { Card, CardBody, CardHeader } from '@/design-system/components/card.tsx';
import { EmailText } from '@/design-system/components/data-table.tsx';
import { DetailRow } from '@/design-system/patterns/detail-row.tsx';
import { PageHeader } from '@/design-system/patterns/page-header.tsx';
import { PageLayout } from '@/design-system/patterns/page-layout.tsx';
import { usePageTitle } from '@/lib/use-page-title.ts';

import { ChangeEmailForm } from './change-email-form.tsx';
import { ChangePasswordForm } from './change-password-form.tsx';
import { ProfileNameForm } from './profile-name-form.tsx';

export interface AccountPageProps {
  fullName: string;
  email: string;
  clinicName: string;
  roleNames: string[];
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card labelledBy={id}>
      <CardHeader id={id} title={title} headingLevel={2} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

/** The person's own details: their name and email (each changed by its own form) and their password. */
export function AccountPage({ fullName, email, clinicName, roleNames }: AccountPageProps) {
  const { t } = useLingui();
  usePageTitle(t`My account`);
  return (
    <PageLayout width="reading">
      <PageHeader title={t`My account`} />

      <Part id="details-heading" title={t`Your details`}>
        <dl className="flex flex-col gap-3">
          <DetailRow label={t`Email`}>
            <EmailText email={email} />
          </DetailRow>
          {clinicName !== '' && <DetailRow label={t`Clinic`}>{clinicName}</DetailRow>}
          {roleNames.length > 0 && <DetailRow label={t`Role`}>{roleNames.join(', ')}</DetailRow>}
        </dl>
      </Part>

      <Part id="name-heading" title={t`Your name`}>
        <ProfileNameForm fullName={fullName} />
      </Part>

      <Part id="email-heading" title={t`Change email`}>
        <ChangeEmailForm currentEmail={email} />
      </Part>

      <Part id="password-heading" title={t`Change password`}>
        <ChangePasswordForm email={email} />
      </Part>
    </PageLayout>
  );
}

import { useLingui } from '@lingui/react/macro';
import { ArrowLeft } from 'lucide-react';

import type { ApiError } from '@/api/errors.ts';
import { RecordNotFound } from '@/design-system/patterns/centered-message.tsx';
import { AppLink } from '@/lib/app-link.tsx';

export function BackToPatients() {
  const { t } = useLingui();
  return (
    <AppLink href="/patients" className="inline-flex min-h-target items-center gap-2 self-start">
      <ArrowLeft aria-hidden="true" className="size-5" />
      {t`All patients`}
    </AppLink>
  );
}

/** An unknown id, another clinic's patient (the API never says which) or a broken link. */
export function isPatientNotFound(error: ApiError): boolean {
  return error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED';
}

export function PatientNotFound() {
  const { t } = useLingui();
  return <RecordNotFound title={t`We could not find this patient`} back={<BackToPatients />} />;
}

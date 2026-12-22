import { useLingui } from '@lingui/react/macro';

import type { ApiError } from '@/api/errors.ts';
import { RecordNotFound } from '@/design-system/patterns/centered-message.tsx';
import { AppLink } from '@/lib/app-link.tsx';

/** An unknown id, another clinic's consultation (the API never says which) or a broken link. */
export function isConsultationNotFound(error: ApiError): boolean {
  return error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED';
}

export function ConsultationNotFound() {
  const { t } = useLingui();
  return (
    <RecordNotFound
      title={t`We could not find this consultation`}
      back={
        <AppLink href="/appointments" standalone>
          {t`Appointments`}
        </AppLink>
      }
    />
  );
}

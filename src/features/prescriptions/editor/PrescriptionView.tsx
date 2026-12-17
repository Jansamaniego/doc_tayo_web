import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { AppButtonLink } from '@/lib/app-link.tsx';
import type { Prescription } from '@/features/consultations/api/encounters.ts';
import { Section, useMoment } from '@/features/consultations/record/RecordSections.tsx';

/**
 * A prescription as text (P10-51): the medicines in print order, the generic name first and the brand
 * below it, then the notes; once signed, its number and when it was issued, in the branch's zone.
 */
export function PrescriptionView({
  prescription,
  timeZone,
  printHref,
  children,
}: {
  prescription: Prescription;
  timeZone: string;
  /** Where **Print prescription** goes; none (a past record, a voided consultation) without it. */
  printHref?: string | undefined;
  /** More actions under Print (sending a signed prescription, 10.18). */
  children?: ReactNode;
}) {
  const { t } = useLingui();
  const moment = useMoment(timeZone);
  const { prescriptionNumber, issuedAt } = prescription;
  return (
    <Section title={t`Prescription`}>
      {prescriptionNumber && issuedAt ? (
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{prescriptionNumber}</p>
          <p className="text-ink-secondary">{t`Issued ${moment(issuedAt)}`}</p>
        </div>
      ) : (
        <p className="text-ink-secondary">
          {t`Draft prescription: not issued until the consultation is signed.`}
        </p>
      )}
      <ol className="flex flex-col gap-4">
        {prescription.items.map((item) => {
          const details = [item.strength, item.dosageForm, item.quantity].filter(
            (part) => part !== null,
          );
          const duration = item.duration;
          return (
            <li key={item.position} className="flex flex-col gap-1 border-l-4 border-divider pl-4">
              <p className="break-words font-semibold">{item.genericName}</p>
              {item.brandName !== null && <p className="break-words">{`(${item.brandName})`}</p>}
              {details.length > 0 && <p className="break-words">{details.join(' · ')}</p>}
              <p className="whitespace-pre-wrap break-words">{item.instructions}</p>
              {duration !== null && <p className="break-words">{t`Duration: ${duration}`}</p>}
            </li>
          );
        })}
      </ol>
      {prescription.notes !== null && (
        <p className="whitespace-pre-wrap break-words">{prescription.notes}</p>
      )}
      {printHref && (
        <div>
          <AppButtonLink href={printHref} variant="secondary">
            {t`Print prescription`}
          </AppButtonLink>
        </div>
      )}
      {children}
    </Section>
  );
}

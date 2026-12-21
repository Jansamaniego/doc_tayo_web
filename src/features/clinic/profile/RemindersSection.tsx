import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError, type ApiError } from '@/api/errors.ts';
import { Card, CardBody, CardHeader } from '@/design-system/components/card.tsx';
import { Switch } from '@/design-system/components/choice-fields.tsx';
import { ErrorState } from '@/design-system/components/state-views.tsx';
import { notify } from '@/design-system/components/toast.tsx';
import { DetailRow } from '@/design-system/patterns/detail-row.tsx';
import { PermissionNote } from '@/design-system/patterns/permission.tsx';

import { useUpdateClinicProfile, type ClinicProfile } from '../api/tenant.ts';

/** The clinic's one reminder setting and, in plain words, what the server does with it (Q75). */
export function RemindersSection({
  clinic,
  mayChange,
}: {
  clinic: ClinicProfile;
  mayChange: boolean;
}) {
  const { t } = useLingui();
  const update = useUpdateClinicProfile();
  const [failure, setFailure] = useState<ApiError | undefined>();
  // While saving, show what was chosen. A failed save falls back to what the clinic has.
  const on =
    (update.isPending ? update.variables.appointmentRemindersEnabled : undefined) ??
    clinic.appointmentRemindersEnabled;

  async function save(enabled: boolean): Promise<void> {
    setFailure(undefined);
    try {
      await update.mutateAsync({ appointmentRemindersEnabled: enabled });
      notify.success(enabled ? t`Reminders turned on.` : t`Reminders turned off.`);
    } catch (error) {
      setFailure(asApiError(error));
    }
  }

  return (
    <Card labelledBy="clinic-reminders">
      <CardHeader id="clinic-reminders" title={t`Appointment reminders`} headingLevel={2} />
      <CardBody>
        <div className="flex flex-col gap-4">
          {failure && (
            <ErrorState message={messageForError(failure)} requestId={failure.requestId} />
          )}
          {mayChange ? (
            <Switch
              label={t`Email patients a reminder the day before`}
              checked={on}
              disabled={update.isPending}
              onCheckedChange={(enabled) => void save(enabled)}
            />
          ) : (
            <>
              <dl>
                <DetailRow label={t`Email reminders`}>{on ? t`On` : t`Off`}</DetailRow>
              </dl>
              <PermissionNote>{t`Only an owner or clinic admin can turn reminders on or off.`}</PermissionNote>
            </>
          )}
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li>{t`Sent only for booked appointments that are still scheduled, to patients who have an email address and have not opted out.`}</li>
            <li>{t`Sent within 24 hours before the appointment, never in the last 2 hours, and not between 9 PM and 7 AM.`}</li>
            <li>{t`An appointment booked less than 12 hours ahead gets none.`}</li>
            <li>{t`A moved appointment gets a new reminder. A cancelled one gets nothing: there is no cancellation notice.`}</li>
          </ul>
          {clinic.contactEmail === null && (
            <p className="text-ink-secondary">
              {t`Add the clinic's contact email above so patients' replies reach you. Reminders ask patients to call the branch phone, or the clinic's phone if the branch has none.`}
            </p>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

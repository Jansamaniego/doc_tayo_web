import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { messageForError } from '@/api/error-messages.ts';
import { asApiError } from '@/api/errors.ts';
import { Checkbox } from '@/design-system/components/choice-fields.tsx';
import { DateField, TimeField } from '@/design-system/components/date-fields.tsx';
import { SelectField, type Option } from '@/design-system/components/select-fields.tsx';
import { ErrorState } from '@/design-system/components/state-views.tsx';
import { TextField } from '@/design-system/components/text-fields.tsx';
import { formatDuration } from '@/lib/duration.ts';

import {
  bookingEnd,
  bookingLength,
  type BookingField,
  type BookingValues,
} from './appointment-form-values.ts';
import { FreeHours } from './FreeHours.tsx';
import { isPractitioner, PractitionerPicker } from './PractitionerPicker.tsx';
import type { AppointmentChoices } from './use-appointment-choices.ts';

/** What these fields change. */
export type AppointmentFieldValues = Pick<
  BookingValues,
  'practitionerId' | 'serviceId' | 'date' | 'start' | 'end' | 'nextDay' | 'reason'
>;

export function useAppointmentLabels(): Record<BookingField, string> {
  const { t } = useLingui();
  return {
    branchId: t`Branch`,
    patientId: t`Patient`,
    practitionerMembershipId: t`Practitioner`,
    serviceId: t`Service`,
    date: t`Date`,
    startsAt: t`Start`,
    endsAt: t`End`,
    reason: t`Purpose of visit`,
  };
}

/** Practitioner, service, time and purpose: what booking and editing share. */
export function AppointmentFields({
  choices,
  branch,
  timeZone,
  clinicZone,
  values,
  minutes,
  errors,
  dateLimits,
  onChange,
  booked,
  hoursNote,
}: {
  choices: AppointmentChoices;
  branch: { id: string; name: string } | undefined;
  /** The branch's zone. */
  timeZone: string;
  clinicZone: string;
  values: BookingValues;
  /** The length proposed until the end is typed. */
  minutes: number;
  errors: Partial<Record<string, string>>;
  dateLimits: { min: string; max: string };
  onChange: (changes: Partial<AppointmentFieldValues>) => void;
  /** What an appointment already has: offered even when no longer on the lists. */
  booked?: { practitioner: Option & { profileId: string }; service: Option | undefined };
  /** A line under the free hours. */
  hoursNote?: ReactNode;
}) {
  const { t } = useLingui();
  const labels = useAppointmentLabels();
  const { practitioners = [], services, readFailure } = choices;
  const scheduled = values.kind === 'scheduled';
  const ending = bookingEnd({ ...values, minutes });
  const length = bookingLength({ values, minutes, timeZone });
  const lengthText = length === undefined ? undefined : formatDuration(length);

  const listed = practitioners
    .filter(isPractitioner)
    .find((entry) => entry.membershipId === values.practitionerId);
  const bookedPractitioner = booked?.practitioner;
  const profileId =
    listed?.practitioner.profileId ??
    (bookedPractitioner?.value === values.practitionerId
      ? bookedPractitioner.profileId
      : undefined);
  const bookedName = bookedPractitioner?.label ?? '';

  const serviceOptions = (services ?? []).map((item) => ({ value: item.id, label: item.name }));
  const bookedService = booked?.service;
  if (bookedService && !serviceOptions.some((option) => option.value === bookedService.value)) {
    const name = bookedService.label;
    // A service deactivated since the booking may stay.
    serviceOptions.push({
      value: bookedService.value,
      label: services ? t`${name} (no longer offered)` : name,
    });
  }

  return (
    <>
      {readFailure?.isError && (
        <ErrorState
          message={messageForError(asApiError(readFailure.error))}
          requestId={asApiError(readFailure.error).requestId}
          onRetry={() => {
            void readFailure.refetch();
          }}
        />
      )}
      <PractitionerPicker
        everyone={practitioners}
        atBranch={new Set(choices.atBranch.map((entry) => entry.membershipId))}
        branchName={branch?.name}
        value={values.practitionerId}
        onChange={(practitionerId) => {
          onChange({ practitionerId });
        }}
        error={errors.practitionerMembershipId}
        booked={
          bookedPractitioner && {
            value: bookedPractitioner.value,
            label: choices.practitioners ? t`${bookedName} (not in the list)` : bookedName,
          }
        }
      />
      <SelectField
        label={labels.serviceId}
        name="serviceId"
        error={errors.serviceId}
        value={values.serviceId}
        options={[{ value: '', label: t`No service` }, ...serviceOptions]}
        onChange={(serviceId) => {
          onChange({ serviceId });
        }}
      />
      {scheduled && (
        <>
          <DateField
            legend={labels.date}
            name="date"
            error={errors.date}
            value={values.date}
            min={dateLimits.min}
            max={dateLimits.max}
            onChange={(date) => {
              onChange({ date });
            }}
          />
          {branch && timeZone !== clinicZone && <p>{t`Times are in ${timeZone}.`}</p>}
          <TimeField
            legend={labels.startsAt}
            name="startsAt"
            error={errors.startsAt}
            value={values.start}
            onChange={(start) => {
              onChange({ start });
            }}
          />
          <TimeField
            legend={labels.endsAt}
            name="endsAt"
            error={errors.endsAt}
            value={ending.end}
            onChange={(end) => {
              onChange({ end, nextDay: ending.nextDay });
            }}
          />
          {ending.end !== '' && values.start !== '' && ending.end < values.start && (
            <Checkbox
              label={t`Ends the next day`}
              checked={ending.nextDay}
              onCheckedChange={(checked) => {
                onChange({ end: ending.end, nextDay: checked === true });
              }}
            />
          )}
          {lengthText !== undefined && <p>{t`Length: ${lengthText}`}</p>}
          {choices.isOpen && profileId && branch && values.date !== '' && (
            <FreeHours
              profileId={profileId}
              branchId={branch.id}
              date={values.date}
              onPick={(start) => {
                onChange({ start });
              }}
            />
          )}
          {choices.isOpen && profileId && hoursNote}
        </>
      )}
      <TextField
        label={labels.reason}
        name="reason"
        optional
        hint={t`For example follow-up or medical certificate. Not symptoms: every staff member can read this.`}
        error={errors.reason}
        value={values.reason}
        autoComplete="off"
        onChange={(event) => {
          onChange({ reason: event.target.value });
        }}
      />
    </>
  );
}

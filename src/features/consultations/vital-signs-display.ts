import { t } from '@lingui/core/macro';

import type { Encounter } from './api/encounters.ts';

type Measurements = Omit<Encounter['vitalSigns'][number], 'id' | 'measuredAt' | 'recordedBy'>;

export interface VitalSignLine {
  label: string;
  /** With its unit's symbol: "37.2 °C". */
  shown: string;
  /** With its unit in words, for a screen reader: "37.2 degrees Celsius". */
  spoken: string;
}

/** The measurements of one set, in a fixed order, leaving out what was not measured. */
export function vitalSignsLines(set: Measurements): VitalSignLine[] {
  const lines: VitalSignLine[] = [];
  const add = (value: number | null, line: (text: string) => VitalSignLine): void => {
    // The API sends JSON numbers with their decimals (37.2, 68.45): shown as sent.
    if (value !== null) lines.push(line(String(value)));
  };
  const { systolicMmhg: systolic, diastolicMmhg: diastolic } = set;
  if (systolic !== null && diastolic !== null) {
    lines.push({
      label: t`Blood pressure`,
      shown: `${systolic}/${diastolic} mmHg`,
      spoken: t`${systolic} over ${diastolic} millimetres of mercury`,
    });
  }
  add(set.heartRateBpm, (value) => ({
    label: t`Heart rate`,
    shown: `${value} /min`,
    spoken: t`${value} beats per minute`,
  }));
  add(set.respiratoryRate, (value) => ({
    label: t`Breathing rate`,
    shown: `${value} /min`,
    spoken: t`${value} breaths per minute`,
  }));
  add(set.temperatureC, (value) => ({
    label: t`Temperature`,
    shown: `${value} °C`,
    spoken: t`${value} degrees Celsius`,
  }));
  add(set.oxygenSaturationPct, (value) => ({
    label: t`Oxygen saturation`,
    shown: `${value}%`,
    spoken: t`${value} percent`,
  }));
  add(set.weightKg, (value) => ({
    label: t`Weight`,
    shown: `${value} kg`,
    spoken: t`${value} kilograms`,
  }));
  add(set.heightCm, (value) => ({
    label: t`Height`,
    shown: `${value} cm`,
    spoken: t`${value} centimetres`,
  }));
  add(set.bmi, (value) => ({ label: t`BMI`, shown: value, spoken: value }));
  return lines;
}

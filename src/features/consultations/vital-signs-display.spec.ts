import { describe, expect, it } from 'vitest';

import { vitalSignsLines } from './vital-signs-display.ts';

const empty = {
  systolicMmhg: null,
  diastolicMmhg: null,
  heartRateBpm: null,
  respiratoryRate: null,
  temperatureC: null,
  oxygenSaturationPct: null,
  weightKg: null,
  heightCm: null,
  bmi: null,
};

describe('vitalSignsLines (a set of measurements, shown and spoken)', () => {
  it('names every measurement with its unit, in a fixed order', () => {
    expect(
      vitalSignsLines({
        systolicMmhg: 120,
        diastolicMmhg: 80,
        heartRateBpm: 72,
        respiratoryRate: 16,
        temperatureC: 37.2,
        oxygenSaturationPct: 98,
        weightKg: 68.45,
        heightCm: 170.5,
        bmi: 23.5,
      }),
    ).toEqual([
      {
        label: 'Blood pressure',
        shown: '120/80 mmHg',
        spoken: '120 over 80 millimetres of mercury',
      },
      { label: 'Heart rate', shown: '72 /min', spoken: '72 beats per minute' },
      { label: 'Breathing rate', shown: '16 /min', spoken: '16 breaths per minute' },
      { label: 'Temperature', shown: '37.2 °C', spoken: '37.2 degrees Celsius' },
      { label: 'Oxygen saturation', shown: '98%', spoken: '98 percent' },
      { label: 'Weight', shown: '68.45 kg', spoken: '68.45 kilograms' },
      { label: 'Height', shown: '170.5 cm', spoken: '170.5 centimetres' },
      { label: 'BMI', shown: '23.5', spoken: '23.5' },
    ]);
  });

  it('leaves out what was not measured', () => {
    expect(vitalSignsLines({ ...empty, temperatureC: 38 }).map((line) => line.shown)).toEqual([
      '38 °C',
    ]);
  });
});

import { describe, expect, it } from 'vitest';

import {
  EMPTY_VITAL_SIGNS,
  measuredAtFor,
  toMeasurements,
  vitalSignsProblems,
  type VitalSignField,
  type VitalSignsText,
} from './vital-sign-rules.ts';

const typed = (over: Partial<VitalSignsText>): VitalSignsText => ({
  ...EMPTY_VITAL_SIGNS,
  ...over,
});
const problemsOf = (over: Partial<VitalSignsText>) =>
  Object.fromEntries(vitalSignsProblems(typed(over)).map(({ field, message }) => [field, message]));

describe('vitalSignsProblems: the API’s limits, checked before sending', () => {
  it('asks for at least one measurement', () => {
    expect(vitalSignsProblems(EMPTY_VITAL_SIGNS)).toEqual([
      { field: 'measurements', message: 'Enter at least one measurement.' },
    ]);
    expect(problemsOf({ heightCm: '   ' })).toEqual({
      measurements: 'Enter at least one measurement.',
    });
  });

  it.each<[VitalSignField, string, string, string, string, string]>([
    // field, lowest, highest, just below, just above, the message
    ['heartRateBpm', '20', '250', '19', '251', 'Enter 20 to 250 beats per minute.'],
    ['respiratoryRate', '4', '80', '3', '81', 'Enter 4 to 80 breaths per minute.'],
    ['temperatureC', '30.0', '45.0', '29.9', '45.1', 'Enter 30.0 to 45.0 °C.'],
    ['oxygenSaturationPct', '50', '100', '49', '101', 'Enter 50 to 100%.'],
    ['weightKg', '0.3', '400', '0.29', '400.01', 'Enter 0.3 to 400 kg.'],
    ['heightCm', '20', '260', '19.9', '260.1', 'Enter 20 to 260 cm.'],
  ])('%s: %s and %s are accepted, %s and %s are not', (field, low, high, below, above, message) => {
    expect(problemsOf({ [field]: low })).toEqual({});
    expect(problemsOf({ [field]: high })).toEqual({});
    expect(problemsOf({ [field]: below })).toEqual({ [field]: message });
    expect(problemsOf({ [field]: above })).toEqual({ [field]: message });
  });

  it('checks blood pressure at its limits: systolic 40 to 300, diastolic 20 to 200', () => {
    expect(problemsOf({ systolicMmhg: '40', diastolicMmhg: '20' })).toEqual({});
    expect(problemsOf({ systolicMmhg: '300', diastolicMmhg: '200' })).toEqual({});
    expect(problemsOf({ systolicMmhg: '39', diastolicMmhg: '20' })).toEqual({
      systolicMmhg: 'Enter 40 to 300 mmHg.',
    });
    expect(problemsOf({ systolicMmhg: '301', diastolicMmhg: '201' })).toEqual({
      systolicMmhg: 'Enter 40 to 300 mmHg.',
      diastolicMmhg: 'Enter 20 to 200 mmHg.',
    });
  });

  it('takes both blood pressure numbers or neither, the systolic above the diastolic', () => {
    expect(problemsOf({ systolicMmhg: '120' })).toEqual({
      diastolicMmhg: 'Enter both blood pressure numbers, or neither.',
    });
    expect(problemsOf({ diastolicMmhg: '80' })).toEqual({
      systolicMmhg: 'Enter both blood pressure numbers, or neither.',
    });
    expect(problemsOf({ systolicMmhg: '80', diastolicMmhg: '80' })).toEqual({
      systolicMmhg: 'The systolic number must be higher than the diastolic.',
    });
    expect(problemsOf({ systolicMmhg: '81', diastolicMmhg: '80' })).toEqual({});
  });

  it('allows one decimal for temperature and height, two for weight, none for the counts', () => {
    expect(problemsOf({ temperatureC: '37.25' })).toEqual({
      temperatureC: 'Use at most one decimal, for example 37.2.',
    });
    expect(problemsOf({ heightCm: '170.55' })).toEqual({
      heightCm: 'Use at most one decimal, for example 170.5.',
    });
    expect(problemsOf({ weightKg: '68.45' })).toEqual({});
    expect(problemsOf({ weightKg: '68.455' })).toEqual({
      weightKg: 'Use at most two decimals, for example 68.45.',
    });
    expect(problemsOf({ heartRateBpm: '72.5' })).toEqual({ heartRateBpm: 'Enter a whole number.' });
    expect(problemsOf({ systolicMmhg: '120.0', diastolicMmhg: '80' })).toEqual({
      systolicMmhg: 'Enter a whole number.',
    });
  });

  it.each(['abc', '-5', '37,2', '1e2', '.5', '37.', '0x20'])('refuses %s as a number', (text) => {
    expect(problemsOf({ temperatureC: text })).toEqual({
      temperatureC: 'Enter a number, for example 37.2.',
    });
  });
});

describe('toMeasurements: what is sent', () => {
  it('sends only what was measured, as JSON numbers that keep their decimals exactly', () => {
    const measurements = toMeasurements(
      typed({
        systolicMmhg: '120',
        diastolicMmhg: ' 80 ',
        temperatureC: '37.2',
        weightKg: '0.3',
        heightCm: '170.5',
      }),
    );
    expect(measurements).toEqual({
      systolicMmhg: 120,
      diastolicMmhg: 80,
      temperatureC: 37.2,
      weightKg: 0.3,
      heightCm: 170.5,
    });
    expect(JSON.stringify(measurements)).toBe(
      '{"systolicMmhg":120,"diastolicMmhg":80,"temperatureC":37.2,"weightKg":0.3,"heightCm":170.5}',
    );
    expect(JSON.stringify(toMeasurements(typed({ weightKg: '68.45' })))).toBe('{"weightKg":68.45}');
  });
});

describe('measuredAtFor: an earlier time today, in the branch’s zone', () => {
  // 10:00 AM on 7 December in Manila; 9 PM on 6 December in New York (the runner).
  const now = new Date('2026-12-07T02:00:00.000Z');
  const timeZone = 'Asia/Manila';

  it('is today’s date in the branch’s zone, whatever the computer’s zone', () => {
    expect(measuredAtFor({ time: '09:15', timeZone, now })).toEqual({
      iso: '2026-12-07T01:15:00.000Z',
    });
    expect(measuredAtFor({ time: '10:00', timeZone, now })).toEqual({
      iso: '2026-12-07T02:00:00.000Z',
    });
  });

  it('may not be in the future, and needs a time', () => {
    expect(measuredAtFor({ time: '10:01', timeZone, now })).toEqual({
      problem: 'This time has not come yet. Choose an earlier time.',
    });
    expect(measuredAtFor({ time: '', timeZone, now })).toEqual({
      problem: 'Choose the time it was measured.',
    });
  });
});

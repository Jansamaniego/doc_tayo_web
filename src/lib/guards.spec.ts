import { describe, expect, it } from 'vitest';

import { isOptionalText, isRecord } from './guards.ts';

describe('isRecord', () => {
  it('is true for an object with fields, also an empty one', () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord({})).toBe(true);
  });

  it.each([null, undefined, [], 'text', 1, true])('is false for %j', (value) => {
    expect(isRecord(value)).toBe(false);
  });
});

describe('isOptionalText', () => {
  it('is true for text and for a left-out value', () => {
    expect(isOptionalText('')).toBe(true);
    expect(isOptionalText(undefined)).toBe(true);
  });

  it.each([null, 1, {}, []])('is false for %j', (value) => {
    expect(isOptionalText(value)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';

import { bytesOfDataUrl, fitSize, LIMITS, smaller } from './signature-image.ts';

describe('fitSize: a picture into the API’s limits (100–2000 × 30–1000 px)', () => {
  it('keeps a picture that is inside the limits as it is', () => {
    expect(fitSize({ width: 600, height: 200 })).toEqual({ width: 600, height: 200 });
    expect(fitSize({ width: 100, height: 30 })).toEqual({ width: 100, height: 30 });
    expect(fitSize({ width: 2000, height: 1000 })).toEqual({ width: 2000, height: 1000 });
  });

  it('scales a too wide picture down, keeping its shape', () => {
    expect(fitSize({ width: 4000, height: 800 })).toEqual({ width: 2000, height: 400 });
  });

  it('scales a too tall picture down, keeping its shape', () => {
    expect(fitSize({ width: 1500, height: 3000 })).toEqual({ width: 500, height: 1000 });
  });

  it('scales a photo to the limit that bites first', () => {
    // 4032 × 3024: the height (1000) limits, not the width.
    const fitted = fitSize({ width: 4032, height: 3024 });
    expect(fitted).toEqual({ width: 1333, height: 1000 });
  });

  it('never goes over a limit, even after rounding', () => {
    const fitted = fitSize({ width: 2001, height: 999 });
    expect(fitted).not.toBeNull();
    expect(fitted?.width).toBeLessThanOrEqual(LIMITS.maxWidth);
    expect(fitted?.height).toBeLessThanOrEqual(LIMITS.maxHeight);
  });

  it.each([
    [99, 200],
    [600, 29],
    [0, 0],
  ])('refuses a picture of %i × %i px as too small', (width, height) => {
    expect(fitSize({ width, height })).toBeNull();
  });

  it('refuses a picture that is too small once scaled down (a very long thin strip)', () => {
    expect(fitSize({ width: 8000, height: 40 })).toBeNull();
  });
});

describe('smaller: the next size to try when a picture is over 200 KB', () => {
  it('scales by three quarters, keeping the shape', () => {
    expect(smaller({ width: 800, height: 400 })).toEqual({ width: 600, height: 300 });
  });

  it('gives up (null) when the next size would be too small', () => {
    expect(smaller({ width: 120, height: 36 })).toBeNull();
  });
});

describe('bytesOfDataUrl: what the API will count', () => {
  it('counts the decoded bytes of a base64 data URL', () => {
    // "abc" = 3 bytes = "YWJj"; "ab" = 2 bytes = "YWI="; "a" = 1 byte = "YQ==".
    expect(bytesOfDataUrl('data:image/png;base64,YWJj')).toBe(3);
    expect(bytesOfDataUrl('data:image/png;base64,YWI=')).toBe(2);
    expect(bytesOfDataUrl('data:image/png;base64,YQ==')).toBe(1);
  });

  it('knows the limit is 200 KB', () => {
    expect(LIMITS.maxBytes).toBe(200 * 1024);
  });
});

import { describe, expect, it } from 'vitest';

import { ApiError, type ClientErrorCode } from '@/api/errors.ts';

import { hasOwnWords, summaryFailure } from './summary-errors.ts';

const apiError = (code: ClientErrorCode, status = 400) =>
  new ApiError({ status, code, message: 'Server text', requestId: 'r', details: [] });

describe('summaryFailure (what a refused summary change says, and whether to read it again)', () => {
  it('leaves field problems to their fields', () => {
    expect(summaryFailure({ error: apiError('VALIDATION_FAILED') })).toEqual({
      message: undefined,
      reread: false,
    });
  });

  it.each([
    ['NOT_FOUND', 404, 'We could not find this entry.', true],
    ['CONFLICT', 409, 'This entry changed meanwhile. Check it, then try again.', true],
    ['VERSION_CONFLICT', 409, 'This entry changed meanwhile. Check it, then try again.', true],
    [
      'PATIENT_ARCHIVED',
      409,
      'This patient record is archived. Restore it before changing it.',
      false,
    ],
    ['FORBIDDEN', 403, 'You cannot change this part of the clinical summary.', false],
  ] as const)('%s says "%s"', (code, status, message, reread) => {
    expect(summaryFailure({ error: apiError(code, status) })).toEqual({ message, reread });
  });

  it('names the entry already on the list when it is known', () => {
    expect(
      summaryFailure({ error: apiError('CONFLICT_UNIQUE', 409), existing: 'Penicillin' }),
    ).toEqual({ message: 'Already on the list: Penicillin.', reread: true });
    expect(summaryFailure({ error: apiError('CONFLICT_UNIQUE', 409) })).toEqual({
      message: 'Already on the list.',
      reread: true,
    });
  });

  it('falls back to the usual message for anything else', () => {
    expect(summaryFailure({ error: apiError('IDEMPOTENCY_KEY_IN_USE', 409) })).toEqual({
      message: 'Still saving. Please wait a moment.',
      reread: false,
    });
  });
});

describe('hasOwnWords (the rest are shown with their request id, for support)', () => {
  it.each([
    ['NOT_FOUND', true],
    ['CONFLICT_UNIQUE', true],
    ['CONFLICT', true],
    ['VERSION_CONFLICT', true],
    ['PATIENT_ARCHIVED', true],
    ['FORBIDDEN', true],
    ['VALIDATION_FAILED', false],
    ['INTERNAL_ERROR', false],
    ['NETWORK_ERROR', false],
  ] as const)('%s: %s', (code, own) => {
    expect(hasOwnWords(apiError(code))).toBe(own);
  });
});

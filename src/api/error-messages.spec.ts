import { describe, expect, it } from 'vitest';

import openapi from '../../docs/openapi.json';
import { ApiError } from './errors.ts';
import { messageForError, messageForFieldError } from './error-messages.ts';

const schemas = openapi.components.schemas as unknown as Record<string, { enum: string[] }>;
const errorCodes = schemas.ErrorCode?.enum ?? [];
const fieldCodes = schemas.FieldErrorCode?.enum ?? [];

function apiError(code: string): ApiError {
  return new ApiError({
    status: 400,
    code: code as ApiError['code'],
    message: 'Server fallback text',
    details: [],
    requestId: 'r',
  });
}

describe('error messages', () => {
  it('reads the code lists from the contract', () => {
    expect(errorCodes.length).toBeGreaterThan(20);
    expect(fieldCodes.length).toBeGreaterThan(8);
  });

  it.each(errorCodes)('has an English message for the error code %s', (code) => {
    const text = messageForError(apiError(code));
    expect(text.length).toBeGreaterThan(5);
    expect(text).not.toBe('Server fallback text');
    expect(text).not.toBe(code);
  });

  it.each(fieldCodes)('has an English message for the field code %s', (code) => {
    const text = messageForFieldError({ field: 'x', code: code as never, message: 'Server' });
    expect(text.length).toBeGreaterThan(5);
    expect(text).not.toBe('Server');
    expect(text).not.toBe(code);
  });

  it.each(['APPOINTMENT_OVERLAP', 'PATIENT_ARCHIVED', 'NOT_A_PRACTITIONER'])(
    'words %s for the app: a practitioner, never a doctor',
    (code) => {
      expect(errorCodes).toContain(code);
      expect(messageForError(apiError(code))).not.toMatch(/doctor/i);
    },
  );

  it.each([
    ['APPOINTMENT_OVERLAP', /practitioner already has an appointment/i],
    ['PATIENT_ARCHIVED', /patient record is archived/i],
    ['NOT_A_PRACTITIONER', /cannot be booked/i],
  ])('explains %s', (code, expected) => {
    expect(messageForError(apiError(code))).toMatch(expected);
  });

  it.each([
    ['RECORD_FINALIZED', /signed or voided/i],
    ['NOT_ENCOUNTER_PRACTITIONER', /only the practitioner of this consultation/i],
    ['ENCOUNTER_INCOMPLETE', /assessment or a diagnosis/i],
  ])('explains the consultation code %s, never saying "doctor"', (code, expected) => {
    expect(errorCodes).toContain(code);
    const text = messageForError(apiError(code));
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/doctor/i);
  });

  it.each([
    ['NOT_PROFILE_OWNER', /practitioner themselves/i],
    ['SIGNATURE_MISSING', /signature/i],
    ['PRESCRIBER_DETAILS_MISSING', /profile/i],
  ])('explains the prescription code %s in its own words', (code, expected) => {
    expect(errorCodes).toContain(code);
    expect(messageForError(apiError(code))).toMatch(expected);
  });

  it('has a message for the client-only NETWORK_ERROR', () => {
    expect(messageForError(apiError('NETWORK_ERROR')).toLowerCase()).toContain('connect');
  });

  it('falls back to the server message for a code the client does not know', () => {
    expect(messageForError(apiError('UNKNOWN_ERROR'))).toBe('Server fallback text');
  });

  it('never shows a technical code to the user', () => {
    for (const code of errorCodes) {
      expect(messageForError(apiError(code))).not.toMatch(/[A-Z]{3,}_[A-Z_]+/);
    }
  });
});

describe('error messages: the warm voice (plans/17-ui-revamp.md §5.1)', () => {
  it.each([...errorCodes, 'NETWORK_ERROR'])(
    'says %s plainly: no "Please", no exclamation mark',
    (code) => {
      const text = messageForError(apiError(code));
      expect(text).not.toMatch(/please/i);
      expect(text).not.toContain('!');
    },
  );

  it.each(fieldCodes)('says the field problem %s plainly: no "Please"', (code) => {
    expect(
      messageForFieldError({ field: 'x', code: code as never, message: 'Server' }),
    ).not.toMatch(/please/i);
  });

  it('says what happened on our side, and what to do next', () => {
    expect(messageForError(apiError('INTERNAL_ERROR'))).toBe(
      'We could not finish that on our side. Try again, or come back in a minute.',
    );
  });
});

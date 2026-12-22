import { describe, expect, it } from 'vitest';

import { looksLikeEmail } from './email.ts';

describe('looksLikeEmail (a quick check of the form only; the server decides)', () => {
  it.each(['ana@example.com', 'a.b+c@clinic.ph', 'x@y.co'])('accepts %s', (value) => {
    expect(looksLikeEmail(value)).toBe(true);
  });

  it.each(['', 'ana', 'ana.example.com', 'ana@example', '@example.com', 'ana @example.com'])(
    'rejects "%s"',
    (value) => {
      expect(looksLikeEmail(value)).toBe(false);
    },
  );
});

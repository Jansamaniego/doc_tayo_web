import { describe, expect, it } from 'vitest';

import { isIcd10Code } from './icd10.ts';

describe('isIcd10Code (the format the API checks, backend 5.5)', () => {
  it.each(['J06.9', 'A90', 'j06.9', 'C4A.0', 'S72.001A', 'QA0.0101', 'J069'])(
    'accepts %s',
    (code) => {
      expect(isIcd10Code(code)).toBe(true);
    },
  );

  it.each(['J6', '06.9', 'J06.', 'J06.12345', 'JJ', '', 'J06 9'])('refuses "%s"', (code) => {
    expect(isIcd10Code(code)).toBe(false);
  });
});

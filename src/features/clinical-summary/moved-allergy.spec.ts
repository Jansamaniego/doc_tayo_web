import { describe, expect, it } from 'vitest';

import { isMovedAllergy } from './moved-allergy.ts';

describe('isMovedAllergy (text moved from the old patient field, not yet reviewed)', () => {
  it('knows only the exact note the backend wrote', () => {
    expect(
      isMovedAllergy({ notes: 'Moved from the patient record; not yet reviewed by a clinician' }),
    ).toBe(true);
    for (const notes of [
      null,
      '',
      'Moved from the patient record; not yet reviewed by a clinician.',
      'moved from the patient record; not yet reviewed by a clinician',
      'Reviewed. Moved from the patient record; not yet reviewed by a clinician',
    ]) {
      expect(isMovedAllergy({ notes })).toBe(false);
    }
  });
});

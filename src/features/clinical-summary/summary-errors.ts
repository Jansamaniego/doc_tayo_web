import { t } from '@lingui/core/macro';

import { messageForError } from '@/api/error-messages.ts';
import type { ApiError } from '@/api/errors.ts';

/** The refusals the clinical summary explains in its own words (P10-45). */
const OWN_WORDS = new Set([
  'NOT_FOUND',
  'CONFLICT_UNIQUE',
  'CONFLICT',
  'VERSION_CONFLICT',
  'PATIENT_ARCHIVED',
  'FORBIDDEN',
]);

/** Whether `summaryFailure` has its own words for it; anything else is shown with its request id. */
export function hasOwnWords(error: ApiError): boolean {
  return OWN_WORDS.has(error.code);
}

/**
 * What a refused change to the clinical summary says, and whether the summary must be read again
 * because what is on screen is out of date (plans/10-consultations.md, P10-45). Field problems are
 * left to their fields.
 */
export function summaryFailure({
  error,
  existing,
}: {
  error: ApiError;
  /** For an entry already on the list: what it is, when the screen knows it. */
  existing?: string | undefined;
}): { message: string | undefined; reread: boolean } {
  switch (error.code) {
    case 'VALIDATION_FAILED':
      return { message: undefined, reread: false };
    case 'NOT_FOUND':
      return { message: t`We could not find this entry.`, reread: true };
    case 'CONFLICT_UNIQUE':
      return {
        message: existing ? t`Already on the list: ${existing}.` : t`Already on the list.`,
        reread: true,
      };
    case 'CONFLICT':
    case 'VERSION_CONFLICT':
      return { message: t`This entry changed meanwhile. Check it, then try again.`, reread: true };
    case 'PATIENT_ARCHIVED':
      return {
        message: t`This patient record is archived. Restore it before changing it.`,
        reread: false,
      };
    case 'FORBIDDEN':
      return { message: t`You cannot change this part of the clinical summary.`, reread: false };
    default:
      return { message: messageForError(error), reread: false };
  }
}

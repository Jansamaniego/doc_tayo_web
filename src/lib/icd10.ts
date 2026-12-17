/**
 * The ICD-10 code format the API checks (backend 5.5), never against the code list: a letter; then two
 * digits, a digit and a letter, or a letter and a digit; then an optional dot and up to four more
 * (`J06.9`, `A90`, `C4A.0`, `S72.001A`, `QA0.0101`). Any letter case; the API stores capitals.
 */
export function isIcd10Code(code: string): boolean {
  return /^[A-Za-z](\d{2}|\d[A-Za-z]|[A-Za-z]\d)(\.?[A-Za-z0-9]{1,4})?$/.test(code);
}

/**
 * Plain checks for the few shapes read before the first screen (the configuration, an API error, the
 * refreshed token, the device preferences). They do not use zod, so zod is not in the startup
 * JavaScript (plan.md §11, plans/13-operations.md 13.0).
 */

/** An object with named fields: not `null`, not a list. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Text, or left out (`undefined`). `null` is not "left out". */
export function isOptionalText(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

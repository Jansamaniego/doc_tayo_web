// The ONLY place that may use browser storage, and only for non-sensitive device preferences.
// Never tokens, patient data or anything a person typed (privacy rule, plan.md §11).
import type { Language } from '@/i18n/locale.ts';

export interface Preferences {
  /** "This is a shared computer": turns on the inactivity sign-out (plan.md §5.3.1). */
  sharedComputer: boolean;
  lastBranchId: string | null;
  /** The side bar: collapsed or open; `null` follows the screen (plans/17-ui-revamp.md §2.8). */
  sidebarCollapsed: boolean | null;
  /** The language chosen on this device, until the account keeps it (D-25, plans/16-filipino.md). */
  language: Language;
}

/** Whether a stored value has the preference's type: anything else reads as the default. */
const checks: { [Key in keyof Preferences]: (value: unknown) => value is Preferences[Key] } = {
  sharedComputer: (value) => typeof value === 'boolean',
  lastBranchId: (value) => value === null || typeof value === 'string',
  sidebarCollapsed: (value) => value === null || typeof value === 'boolean',
  language: (value) => value === 'en' || value === 'fil',
};

const defaults: Preferences = {
  sharedComputer: false,
  lastBranchId: null,
  sidebarCollapsed: null,
  language: 'en',
};

export type PreferenceKey = keyof Preferences;

const storageKey = (key: PreferenceKey): string => `doctayo.pref.${key}`;

export function readPreference<Key extends PreferenceKey>(key: Key): Preferences[Key] {
  try {
    const raw = window.localStorage.getItem(storageKey(key));
    if (raw === null) return defaults[key];
    const value: unknown = JSON.parse(raw);
    return checks[key](value) ? value : defaults[key];
  } catch {
    return defaults[key];
  }
}

export function writePreference<Key extends PreferenceKey>(
  key: Key,
  value: Preferences[Key],
): void {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    // Storage blocked (private mode): the preference simply is not remembered.
  }
}

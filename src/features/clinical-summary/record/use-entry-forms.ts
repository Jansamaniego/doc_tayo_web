import { useLingui } from '@lingui/react/macro';

import type { Option } from '@/design-system/components/select-fields.tsx';
import { isIcd10Code } from '@/lib/icd10.ts';

import type { ClinicalSummary, NewEntry } from '../api/clinical-summary.ts';

export type Section = NewEntry['section'];
export type Values = Record<string, string>;

/** One field of an add dialog, with the API's limits (the guide, part C). */
export type FieldSpec =
  | {
      kind: 'text' | 'long';
      name: string;
      label: string;
      max: number;
      /** The message when it is left empty; optional fields have none. */
      required?: string;
      hint?: string;
      /** A further check of what was typed. */
      check?: (value: string) => string | undefined;
      /** Shown, and sent, only when this holds. */
      shownIf?: (values: Values) => boolean;
      /** What is sent instead of the trimmed text. */
      sent?: (value: string) => string;
    }
  | { kind: 'choice'; name: string; label: string; options: Option[]; required?: string }
  | { kind: 'date'; name: string; label: string; hint?: string };

export interface EntryForm {
  section: Section;
  /** The dialog's title, also its button: "Add allergy". */
  title: string;
  save: string;
  /** The confirmation, which names the section, never the text. */
  done: string;
  fields: FieldSpec[];
  initial: Values;
  /** The active entry an attempt duplicates, as the list names it. */
  existing: (values: Values, summary: ClinicalSummary) => string | undefined;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The four add dialogs (plans/10-consultations.md, P10-41). */
export function useEntryForms(): Record<Section, EntryForm> {
  const { t } = useLingui();
  const notes: FieldSpec = { kind: 'long', name: 'notes', label: t`Notes`, max: 1000 };
  return {
    allergies: {
      section: 'allergies',
      title: t`Add allergy`,
      save: t`Save allergy`,
      done: t`Allergy recorded.`,
      initial: { severity: 'unknown' },
      fields: [
        {
          kind: 'text',
          name: 'substance',
          label: t`Substance`,
          max: 200,
          required: t`Enter the substance.`,
          hint: t`For example: Penicillin`,
        },
        {
          kind: 'choice',
          name: 'category',
          label: t`Category`,
          required: t`Choose a category.`,
          options: [
            { value: 'medication', label: t`Medication` },
            { value: 'food', label: t`Food` },
            { value: 'environment', label: t`Environment` },
            { value: 'other', label: t`Other` },
          ],
        },
        { kind: 'long', name: 'reaction', label: t`Reaction`, max: 500 },
        {
          kind: 'choice',
          name: 'severity',
          label: t`Severity`,
          options: [
            { value: 'severe', label: t`Severe` },
            { value: 'moderate', label: t`Moderate` },
            { value: 'mild', label: t`Mild` },
            { value: 'unknown', label: t`Not known` },
          ],
        },
        {
          kind: 'date',
          name: 'onset',
          label: t`Onset`,
          hint: t`As much as the patient remembers.`,
        },
        notes,
      ],
      existing: (values, summary) =>
        summary.allergies.find(
          (allergy) =>
            allergy.status === 'active' && same(allergy.substance, values.substance ?? ''),
        )?.substance,
    },
    conditions: {
      section: 'conditions',
      title: t`Add condition`,
      save: t`Save condition`,
      done: t`Condition recorded.`,
      initial: {},
      fields: [
        {
          kind: 'long',
          name: 'description',
          label: t`Description`,
          max: 500,
          required: t`Enter the description.`,
        },
        {
          kind: 'text',
          name: 'icd10Code',
          label: t`ICD-10 code`,
          max: 20,
          hint: t`Optional. Checked for format only, for example J45.909.`,
          check: (value) =>
            isIcd10Code(value) ? undefined : t`Enter a code such as J45.909 or C4A.0.`,
          sent: (value) => value.toUpperCase(),
        },
        {
          kind: 'date',
          name: 'onset',
          label: t`Onset`,
          hint: t`As much as the patient remembers.`,
        },
        notes,
      ],
      existing: (values, summary) =>
        summary.conditions.find(
          (condition) =>
            condition.status === 'active' && same(condition.description, values.description ?? ''),
        )?.description,
    },
    medications: {
      section: 'medications',
      title: t`Add medication`,
      save: t`Save medication`,
      done: t`Medication recorded.`,
      initial: {},
      fields: [
        {
          kind: 'text',
          name: 'genericName',
          label: t`Generic name`,
          max: 200,
          required: t`Enter the generic name.`,
          hint: t`For example: Metformin`,
        },
        { kind: 'text', name: 'brandName', label: t`Brand name`, max: 200 },
        {
          kind: 'text',
          name: 'strength',
          label: t`Strength`,
          max: 50,
          hint: t`For example: 500 mg`,
        },
        { kind: 'long', name: 'instructions', label: t`Instructions`, max: 500 },
        { kind: 'date', name: 'startedOn', label: t`Started on` },
        notes,
      ],
      existing: () => undefined,
    },
    history: {
      section: 'history',
      title: t`Add history`,
      save: t`Save history`,
      done: t`History recorded.`,
      initial: {},
      fields: [
        {
          kind: 'choice',
          name: 'category',
          label: t`Category`,
          required: t`Choose a category.`,
          options: [
            { value: 'surgery', label: t`Surgery` },
            { value: 'hospitalisation', label: t`Hospital stay` },
            { value: 'family', label: t`Family` },
            { value: 'social', label: t`Social` },
            { value: 'other', label: t`Other` },
          ],
        },
        {
          kind: 'long',
          name: 'description',
          label: t`Description`,
          max: 500,
          required: t`Enter the description.`,
        },
        {
          kind: 'text',
          name: 'relative',
          label: t`Relative`,
          max: 100,
          hint: t`For example: Mother`,
          shownIf: (values) => values.category === 'family',
        },
        {
          kind: 'date',
          name: 'occurredOn',
          label: t`Date`,
          hint: t`As much as the patient remembers.`,
        },
        notes,
      ],
      existing: () => undefined,
    },
  };
}

import { describe, expect, it } from 'vitest';

import { templateAnswer } from '@/test/prescription-print.ts';

import type { PrescriptionTemplate } from '../api/template.ts';
import {
  bodyFrom,
  emptyLine,
  formFieldOf,
  hasChanges,
  LIMITS,
  MAX_HEADER_LINES,
  problemsIn,
  valuesFrom,
} from './template-form-values.ts';

const template = (over: Record<string, unknown> = {}) =>
  templateAnswer(over) as unknown as PrescriptionTemplate;

describe('valuesFrom: the saved template as the form holds it', () => {
  it('copies every setting, with the footer note as text and the signature as a choice', () => {
    const values = valuesFrom(
      template({
        headerLines: ['Diplomate, PAFP', 'Pediatrics'],
        footerNote: 'Bring this next visit.',
        showClinicHours: true,
        embedSignature: false,
        paperSize: 'a5',
      }),
    );
    expect(values.lines.map((line) => line.text)).toEqual(['Diplomate, PAFP', 'Pediatrics']);
    expect(values.footerNote).toBe('Bring this next visit.');
    expect(values.showClinicHours).toBe(true);
    expect(values.signature).toBe('wet');
    expect(values.paperSize).toBe('a5');
  });

  it('shows the defaults of a doctor with no saved template (version 0)', () => {
    const values = valuesFrom(template({ headerLines: [], footerNote: null, version: 0 }));
    expect(values.lines).toEqual([]);
    expect(values.footerNote).toBe('');
    expect(values.signature).toBe('embed');
    expect(values.paperSize).toBe('half_letter');
  });

  it('gives each line its own key, so a line keeps its text when another is removed', () => {
    const keys = valuesFrom(template({ headerLines: ['a', 'b'] })).lines.map((line) => line.key);
    expect(new Set(keys).size).toBe(2);
    expect(emptyLine().key).not.toBe(emptyLine().key);
  });
});

describe('bodyFrom: what PUT sends', () => {
  it('sends the whole template and the version that was read, trimmed', () => {
    const values = valuesFrom(template({ headerLines: ['  Diplomate  '], version: 3 }));
    expect(bodyFrom({ values, version: 3 })).toEqual({
      headerLines: ['Diplomate'],
      footerNote: 'Please bring this prescription on your next visit.',
      showClinicHours: false,
      embedSignature: true,
      paperSize: 'half_letter',
      version: 3,
    });
  });

  it('sends a blank footer note as null, and creates with version 0', () => {
    const values = valuesFrom(template({ footerNote: null, version: 0 }));
    expect(bodyFrom({ values: { ...values, footerNote: '   ' }, version: 0 })).toMatchObject({
      footerNote: null,
      version: 0,
    });
  });

  it('sends the signature choice as embedSignature', () => {
    const values = valuesFrom(template());
    expect(bodyFrom({ values: { ...values, signature: 'wet' }, version: 1 }).embedSignature).toBe(
      false,
    );
  });
});

describe('problemsIn: what must be fixed before sending', () => {
  const base = () => valuesFrom(template({ headerLines: ['a'] }));

  it('accepts a valid template', () => {
    expect(problemsIn(base())).toEqual([]);
  });

  it('keeps the API’s limits', () => {
    expect(LIMITS).toEqual({ headerLine: 120, footerNote: 300 });
    expect(MAX_HEADER_LINES).toBe(3);
  });

  it('refuses a blank header line, saying which', () => {
    const values = { ...base(), lines: [{ key: 'x', text: '  ' }] };
    expect(problemsIn(values)).toEqual([{ field: 'headerLines.0', kind: 'required' }]);
  });

  it.each([
    [120, 0],
    [121, 1],
  ])('a header line of %i characters has %i problem(s)', (length, count) => {
    const values = { ...base(), lines: [{ key: 'x', text: 'a'.repeat(length) }] };
    expect(problemsIn(values)).toHaveLength(count);
    if (count) {
      expect(problemsIn(values)[0]).toEqual({
        field: 'headerLines.0',
        kind: 'too-long',
        limit: 120,
      });
    }
  });

  it('refuses more than 3 lines', () => {
    const lines = ['1', '2', '3', '4'].map((text) => ({ key: text, text }));
    expect(problemsIn({ ...base(), lines })).toEqual([{ field: 'headerLines', kind: 'too-many' }]);
  });

  it.each([
    [300, 0],
    [301, 1],
  ])('a footer note of %i characters has %i problem(s)', (length, count) => {
    expect(problemsIn({ ...base(), footerNote: 'a'.repeat(length) })).toHaveLength(count);
  });
});

describe('hasChanges: whether the form differs from what is saved', () => {
  it('is false for the saved values, even with spaces around the text', () => {
    const saved = template({ headerLines: ['Diplomate'] });
    const values = valuesFrom(saved);
    expect(hasChanges({ values, saved })).toBe(false);
    const spaced = {
      ...values,
      lines: values.lines.map((line) => ({ ...line, text: ' Diplomate ' })),
    };
    expect(hasChanges({ values: spaced, saved })).toBe(false);
  });

  it('is true for a changed setting', () => {
    const saved = template();
    const values = valuesFrom(saved);
    expect(hasChanges({ values: { ...values, paperSize: 'a4' }, saved })).toBe(true);
    expect(
      hasChanges({ values: { ...values, showClinicHours: !values.showClinicHours }, saved }),
    ).toBe(true);
    expect(hasChanges({ values: { ...values, signature: 'wet' }, saved })).toBe(true);
    expect(hasChanges({ values: { ...values, footerNote: 'Other' }, saved })).toBe(true);
    // A line added and left blank is a change too: saving it is refused with the reason.
    expect(
      hasChanges({ values: { ...values, lines: [...values.lines, emptyLine()] }, saved }),
    ).toBe(true);
  });

  it('treats a blank footer note as no note', () => {
    const saved = template({ footerNote: null });
    expect(hasChanges({ values: { ...valuesFrom(saved), footerNote: '  ' }, saved })).toBe(false);
  });
});

describe('formFieldOf', () => {
  it('turns the API’s `headerLines[1]` into the form’s `headerLines.1`', () => {
    expect(formFieldOf('headerLines[1]')).toBe('headerLines.1');
    expect(formFieldOf('footerNote')).toBe('footerNote');
  });
});

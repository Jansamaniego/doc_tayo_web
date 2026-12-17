import { I18nProvider } from '@lingui/react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { i18n } from '@/i18n/index.ts';
import { medicineAnswer } from '@/test/encounters.ts';
import { draftPrintDocument, printDocument, SIGNATURE_IMAGE } from '@/test/prescription-print.ts';

import type { PrescriptionPrint } from '../api/print.ts';
import type { PageSplit } from './paginate.ts';
import { PrescriptionPages, PrescriptionSheet } from './PrescriptionSheet.tsx';

/** A sheet as the browser would measure it, or (no pages given) measured here: one page. */
function show(document: Record<string, unknown>, pages?: PageSplit[]) {
  const typed = document as unknown as PrescriptionPrint;
  return render(
    <I18nProvider i18n={i18n}>
      {pages ? (
        <PrescriptionPages document={typed} pages={pages} />
      ) : (
        <PrescriptionSheet document={typed} />
      )}
    </I18nProvider>,
  );
}
const sheet = () => within(screen.getByRole('region', { name: 'Prescription sheet' }));
/** A printed line by its whole text, even when it is made of pieces (the hours). */
const line = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === 'P' && element.textContent === text;
const manyItems = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    medicineAnswer({ position: index + 1, genericName: `Medicine ${String(index + 1)}` }),
  );

describe('PrescriptionSheet: the printed prescription (P10-53, PP-4)', () => {
  it('lays out every part of a signed prescription', async () => {
    const { container } = show(printDocument());
    const page = sheet();
    expect(page.getByText('Sunrise Clinic')).toBeInTheDocument();
    expect(page.getByText('Main')).toBeInTheDocument();
    expect(page.getByText(line('12 Rizal Street, Quezon City'))).toBeInTheDocument();
    expect(page.getByText('+63281234567')).toBeInTheDocument();
    expect(page.getByText('hello@sunrise.test')).toBeInTheDocument();
    expect(page.getAllByText('Dr. Dan Doctor, MD').length).toBeGreaterThanOrEqual(1);
    expect(page.getByText('Family medicine')).toBeInTheDocument();
    expect(
      page.getByText('Diplomate, Philippine Academy of Family Physicians'),
    ).toBeInTheDocument();
    expect(page.getByText(line('Mon–Fri 9:00 AM–12:00 PM'))).toBeInTheDocument();
    expect(page.getByText('RX-000123')).toBeInTheDocument();
    expect(page.getByText('Juan Dela Cruz')).toBeInTheDocument();
    expect(page.getByText('Dec 7, 2026')).toBeInTheDocument();
    expect(page.getByText('41 years · Male · 5 Mabini Street, Manila')).toBeInTheDocument();
    expect(page.getByRole('img', { name: 'Rx' })).toBeInTheDocument();
    expect(page.getByText('Back in a week')).toBeInTheDocument();
    expect(
      page.getByText('Please bring this prescription on your next visit.'),
    ).toBeInTheDocument();
    expect(page.getByText('PRC No. 0123456')).toBeInTheDocument();
    expect(page.getByText('PTR No. 7654321')).toBeInTheDocument();
    expect(screen.queryByText(/not a valid prescription/)).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('puts the doctor and the clinic side by side in one band at the top, the doctor first', () => {
    show(printDocument());
    const header = screen
      .getByRole('region', { name: 'Prescription sheet' })
      .querySelector('header');
    if (!header) throw new Error('no header');
    const doctor = within(header).getByText('Dr. Dan Doctor, MD');
    const clinic = within(header).getByText('Sunrise Clinic');
    expect(doctor.compareDocumentPosition(clinic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Two blocks in one row, not one tall stack.
    expect(doctor.closest('[data-band]')).toBe(clinic.closest('[data-band]'));
    expect(doctor.closest('[data-band] > *')).not.toBe(clinic.closest('[data-band] > *'));
  });

  it('never breaks a line of hours inside a time or a range, only between them', () => {
    const base = printDocument();
    show({
      ...base,
      header: {
        ...base.header,
        clinicHoursLines: ['Mon–Fri 9:00 AM–12:00 PM, 1:00 PM–5:00 PM', 'Sat 9:00 AM–12:00 PM'],
        contactPhone: '+63 44 693 2807',
      },
    });
    const page = sheet();
    // The words are printed as given.
    const weekdays = page.getByText(line('Mon–Fri 9:00 AM–12:00 PM, 1:00 PM–5:00 PM'));
    expect(page.getByText(line('Sat 9:00 AM–12:00 PM'))).toBeInTheDocument();
    // Each range is one piece that does not wrap; the line breaks only between pieces.
    const pieces = [...weekdays.querySelectorAll('.whitespace-nowrap')].map(
      (piece) => piece.textContent,
    );
    expect(pieces).toEqual(['Mon–Fri', '9:00 AM–12:00 PM,', '1:00 PM–5:00 PM']);
    // A phone number with spaces stays on one line too.
    expect(page.getByText('+63 44 693 2807')).toHaveClass('whitespace-nowrap');
  });

  it('prints the branch name on the clinic name’s line, in a lighter weight', () => {
    show(printDocument());
    const clinic = sheet().getByText('Sunrise Clinic');
    const branch = sheet().getByText('Main');
    const line = clinic.closest('p');
    expect(line).not.toBeNull();
    expect(branch.closest('p')).toBe(line);
    expect(line).toHaveTextContent(/^Sunrise Clinic · Main$/);
    expect(branch).toHaveClass('font-normal');
  });

  it('breaks the clinic address only after a comma, in lines of even length', () => {
    const base = printDocument();
    const address = '377 Milaflor Road, Subd., Balagtas, Bulacan 3016';
    show({ ...base, header: { ...base.header, branchAddress: address } });
    const printed = sheet().getByText(line(address));
    expect(printed).toHaveClass('text-balance');
    const pieces = [...printed.querySelectorAll('.whitespace-nowrap')].map(
      (piece) => piece.textContent,
    );
    expect(pieces).toEqual(['377 Milaflor Road,', 'Subd.,', 'Balagtas,', 'Bulacan 3016']);
  });

  it('prints the patient on two lines: name and date, then age, sex and address', () => {
    show(printDocument());
    const name = sheet().getByText('Juan Dela Cruz').closest('p') as HTMLElement;
    expect(within(name).getByText('Patient')).toBeInTheDocument();
    expect(sheet().getByText('41 years · Male · 5 Mabini Street, Manila')).toBeInTheDocument();
  });

  it('prints each medicine in short lines: the name with strength and form, the quantity, the brand, the sig', () => {
    show(printDocument());
    const [first, second] = sheet().getAllByRole('listitem') as [HTMLElement, HTMLElement];
    const lines = within(first)
      .getAllByText(/\S/)
      .map((element) => element.textContent.trim());
    expect(lines).toEqual([
      'Amoxicillin',
      '500 mg · capsule',
      '#21',
      '(Amoxil)',
      'Sig: One capsule three times a day · 7 days',
    ]);
    const lean = within(second)
      .getAllByText(/\S/)
      .map((element) => element.textContent.trim());
    expect(lean).toEqual(['Paracetamol', 'Sig: When needed']);
  });

  it('leaves out a line the answer has as null', () => {
    const base = printDocument();
    show(
      printDocument({
        header: {
          ...base.header,
          branchAddress: null,
          contactPhone: null,
          contactEmail: null,
          specialization: null,
          headerLines: [],
          clinicHoursLines: [],
        },
        patient: { ...base.patient, ageYears: null, address: null, sex: 'unknown' },
        notes: null,
        footer: { ...base.footer, ptrNumber: null, prcLicenseNumber: null, footerNote: null },
      }),
    );
    const page = sheet();
    expect(page.queryByText(/years/)).toBeNull();
    expect(page.queryByText(/PTR No\./)).toBeNull();
    expect(page.queryByText(/PRC No\./)).toBeNull();
    expect(page.queryByText('Back in a week')).toBeNull();
    expect(page.queryByText(/null|undefined/)).toBeNull();
    expect(page.getByText('Not recorded')).toBeInTheDocument();
  });

  describe('the signature area', () => {
    it('places the stored signature, no larger than its size', () => {
      show(printDocument());
      const image = sheet().getByRole('img', { name: 'Signature of Dr. Dan Doctor, MD' });
      expect(image).toHaveAttribute('src', SIGNATURE_IMAGE);
      expect(image).toHaveAttribute('width', '300');
      expect(image).toHaveAttribute('height', '90');
    });

    it('leaves a line to sign by hand', () => {
      const base = printDocument();
      show(printDocument({ footer: { ...base.footer, signature: null, signatureLine: 'wet' } }));
      expect(sheet().queryByRole('img', { name: /Signature of/ })).toBeNull();
      expect(sheet().getByText('Signature')).toBeInTheDocument();
    });

    it('prints nothing for a draft', () => {
      show(draftPrintDocument());
      expect(sheet().queryByRole('img', { name: /Signature of/ })).toBeNull();
      expect(sheet().queryByText('Signature')).toBeNull();
    });
  });

  it('marks a draft as not valid, at the top and at the foot, and shows no number', async () => {
    const { container } = show(draftPrintDocument());
    expect(screen.getAllByText('DRAFT – not a valid prescription').length).toBeGreaterThanOrEqual(
      2,
    );
    expect(sheet().queryByText(/RX-/)).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('marks a specimen as not valid, with an invented patient and no number', () => {
    show(draftPrintDocument({ isDraft: false, isSpecimen: true }));
    expect(
      screen.getAllByText('SPECIMEN – not a valid prescription').length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('DRAFT – not a valid prescription')).toBeNull();
    expect(sheet().queryByText(/RX-/)).toBeNull();
  });

  it('marks a document with no number as a draft even when nothing says so', () => {
    show(printDocument({ prescriptionNumber: null, issuedAt: null }));
    expect(screen.getAllByText('DRAFT – not a valid prescription').length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it.each([
    ['half_letter', 'print-half-letter'],
    ['a5', 'print-a5'],
    ['letter', 'print-letter'],
    ['a4', 'print-a4'],
  ])('is laid out for %s paper', (paperSize, printClass) => {
    const { container } = show(printDocument({ paperSize }));
    expect(container.querySelector(`.${printClass}`)).not.toBeNull();
  });

  it('shows a calendar date as given, never moved by the computer’s time zone', () => {
    show(printDocument({ patient: { ...printDocument().patient, date: '2026-01-01' } }));
    expect(sheet().getByText('Jan 1, 2026')).toBeInTheDocument();
  });

  it('keeps the medicines in the order given, however they are numbered', () => {
    show(
      printDocument({
        items: [
          medicineAnswer({ position: 2, genericName: 'Second' }),
          medicineAnswer({ position: 1, genericName: 'First' }),
        ],
      }),
    );
    const names = sheet()
      .getAllByRole('listitem')
      .map((item) => item.querySelector('span')?.textContent);
    expect(names).toEqual(['Second', 'First']);
  });

  it('is one page, without a page number, when the browser cannot measure (no layout)', () => {
    show(printDocument({ items: manyItems(12) }));
    expect(sheet().getAllByRole('listitem')).toHaveLength(12);
    expect(screen.queryByText(/^Page \d+ of \d+$/)).toBeNull();
    expect(screen.queryByText('Continued on the next page')).toBeNull();
    expect(screen.queryByRole('group', { name: /^Page/ })).toBeNull();
  });
});

describe('PrescriptionPages: a prescription that needs more than one page (PP-6)', () => {
  const document = () => printDocument({ items: manyItems(5) });
  const pages: PageSplit[] = [
    { items: [0, 1, 2], notes: false },
    { items: [3, 4], notes: true },
  ];
  const pageNamed = (name: string) => within(screen.getByRole('group', { name }));

  it('prints each page as a complete sheet, numbered', async () => {
    const { container } = show(document(), pages);
    expect(screen.getAllByRole('group', { name: /^Page \d of 2$/ })).toHaveLength(2);
    for (const name of ['Page 1 of 2', 'Page 2 of 2']) {
      const page = pageNamed(name);
      expect(page.getByText(name)).toBeInTheDocument();
      expect(page.getByText('Sunrise Clinic')).toBeInTheDocument();
      expect(page.getByText('Juan Dela Cruz')).toBeInTheDocument();
      expect(page.getByText('RX-000123')).toBeInTheDocument();
      expect(page.getByRole('img', { name: 'Rx' })).toBeInTheDocument();
      expect(
        page.getByRole('img', { name: 'Signature of Dr. Dan Doctor, MD' }),
      ).toBeInTheDocument();
      expect(page.getByText('PRC No. 0123456')).toBeInTheDocument();
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it('puts the right medicines on each page and carries the numbering on', () => {
    show(document(), pages);
    expect(pageNamed('Page 1 of 2').getAllByRole('listitem')).toHaveLength(3);
    expect(pageNamed('Page 2 of 2').getAllByRole('listitem')).toHaveLength(2);
    expect(pageNamed('Page 2 of 2').getByText('Medicine 4')).toBeInTheDocument();
    expect(pageNamed('Page 1 of 2').getByRole('list')).toHaveAttribute('start', '1');
    expect(pageNamed('Page 2 of 2').getByRole('list')).toHaveAttribute('start', '4');
  });

  it('says "Continued on the next page" on every page but the last', () => {
    show(document(), pages);
    expect(pageNamed('Page 1 of 2').getByText('Continued on the next page')).toBeInTheDocument();
    expect(pageNamed('Page 2 of 2').queryByText('Continued on the next page')).toBeNull();
  });

  it('prints the notes on the last page only', () => {
    show(document(), pages);
    expect(pageNamed('Page 2 of 2').getByText('Back in a week')).toBeInTheDocument();
    expect(pageNamed('Page 1 of 2').queryByText('Back in a week')).toBeNull();
  });

  it('keeps the draft mark on every page, and no number', () => {
    show(draftPrintDocument({ items: manyItems(5) }), pages);
    for (const name of ['Page 1 of 2', 'Page 2 of 2']) {
      expect(
        pageNamed(name).getAllByText('DRAFT – not a valid prescription').length,
      ).toBeGreaterThanOrEqual(2);
      expect(pageNamed(name).queryByText(/RX-/)).toBeNull();
    }
  });

  it('can have a last page with only the notes', () => {
    show(document(), [
      { items: [0, 1, 2, 3, 4], notes: false },
      { items: [], notes: true },
    ]);
    const last = pageNamed('Page 2 of 2');
    expect(last.getByText('Back in a week')).toBeInTheDocument();
    expect(last.queryByRole('list')).toBeNull();
  });
});

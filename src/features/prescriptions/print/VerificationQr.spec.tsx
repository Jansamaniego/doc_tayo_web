import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';

import { i18n } from '@/i18n/index.ts';
import { draftPrintDocument, printDocument } from '@/test/prescription-print.ts';

import type { PrescriptionPrint } from '../api/print.ts';
import { PrescriptionPages } from './PrescriptionSheet.tsx';

const URL_ = 'https://app.doctayo.example/rx/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE';
const NAME = 'QR code to verify this prescription';

function show(document: Record<string, unknown>) {
  return render(
    <I18nProvider i18n={i18n}>
      <PrescriptionPages
        document={document as unknown as PrescriptionPrint}
        pages={[{ items: [0, 1], notes: true }]}
      />
    </I18nProvider>,
  );
}

/** The dark squares the drawing has, as "column,row". */
function drawn(svg: Element) {
  const d = svg.querySelector('path')?.getAttribute('d') ?? '';
  return [...d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map((m) => `${String(m[1])},${String(m[2])}`);
}

/** The dark squares of the code for `text` at error correction M. */
function encoded(text: string) {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
  const dark: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (data[row * size + column]) dark.push(`${String(column)},${String(row)}`);
    }
  }
  return dark;
}

describe('the QR on the printed prescription (10.22, PS-13)', () => {
  it('encodes the link, says what it is for and names the host', async () => {
    const { container } = show(printDocument({ verificationUrl: URL_ }));
    expect(drawn(screen.getByRole('img', { name: NAME }))).toEqual(encoded(URL_));
    expect(screen.getByText('Scan to verify')).toBeInTheDocument();
    expect(screen.getByText('app.doctayo.example')).toBeInTheDocument();
    // The token is in the code only, never in the page's text.
    expect(container.textContent).not.toContain('AbCdEfGh');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('never splits a licence number from its label in the narrower footer', () => {
    show(printDocument({ verificationUrl: URL_ }));
    expect(screen.getByText('PRC No. 0123456')).toHaveClass('whitespace-nowrap');
    expect(screen.getByText('PTR No. 7654321')).toHaveClass('whitespace-nowrap');
    // One per line: no separator left hanging at the end of the first.
    expect(screen.getByText('PRC No. 0123456').parentElement).not.toHaveTextContent('·');
  });

  it.each([
    ['there is no active link', printDocument()],
    ['it is a draft', draftPrintDocument({ verificationUrl: URL_ })],
    ['it is a specimen', printDocument({ isSpecimen: true, verificationUrl: URL_ })],
    ['the address is not one', printDocument({ verificationUrl: 'not an address' })],
  ])('draws nothing when %s', (_, document) => {
    show(document);
    expect(screen.queryByRole('img', { name: NAME })).not.toBeInTheDocument();
    expect(screen.queryByText('Scan to verify')).not.toBeInTheDocument();
  });
});

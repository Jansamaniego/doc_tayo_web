import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PrintPage } from './print-page.tsx';

describe('PrintPage (print layout primitive)', () => {
  it('lays out a header, the body and a footer', () => {
    render(
      <PrintPage paper="a4" header={<p>Sunrise Clinic</p>} footer={<p>Page footer</p>}>
        <p>Body</p>
      </PrintPage>,
    );
    expect(screen.getByText('Sunrise Clinic')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
    expect(screen.getByText('Page footer')).toBeInTheDocument();
  });

  it('chooses the paper size per template', () => {
    const { container, rerender } = render(
      <PrintPage paper="a4">
        <p>x</p>
      </PrintPage>,
    );
    expect(container.firstElementChild?.className).toContain('print-a4');
    rerender(
      <PrintPage paper="half-letter">
        <p>x</p>
      </PrintPage>,
    );
    expect(container.firstElementChild?.className).toContain('print-half-letter');
  });

  it.each([
    ['a5', 'print-a5'],
    ['letter', 'print-letter'],
  ] as const)('also lays out %s paper', (paper, printClass) => {
    const { container } = render(
      <PrintPage paper={paper}>
        <p>x</p>
      </PrintPage>,
    );
    expect(container.firstElementChild?.className).toContain(printClass);
  });

  it('is a page of the paper’s size: the body between a header at the top and a footer at the foot', () => {
    const { container } = render(
      <PrintPage paper="half-letter" header={<p>Top</p>} footer={<p>Foot</p>}>
        <p>Middle</p>
      </PrintPage>,
    );
    const page = container.firstElementChild as HTMLElement;
    expect([...page.children].map((child) => child.tagName)).toEqual(['HEADER', 'DIV', 'FOOTER']);
    // The body takes the space left, so the footer stays at the foot however short the body is.
    expect(page.children[1]?.className).toContain('flex-1');
    // …and never grows past the page: a body longer than the room is cut at the page, not stretched.
    expect(page.children[1]?.className).toContain('min-h-0');
    expect(page.className).toContain('print-sheet');
  });

  it('leaves out a header or footer it is not given', () => {
    const { container } = render(
      <PrintPage paper="a4">
        <p>Only the body</p>
      </PrintPage>,
    );
    expect(
      [...(container.firstElementChild?.children ?? [])].map((child) => child.tagName),
    ).toEqual(['DIV']);
  });

  it('can say which page of several it is, for a screen reader', () => {
    render(
      <PrintPage paper="a4" label="Page 2 of 3">
        <p>x</p>
      </PrintPage>,
    );
    expect(screen.getByRole('group', { name: 'Page 2 of 3' })).toBeInTheDocument();
  });

  it('is plain on screen and for print only hides nothing it contains', () => {
    const { container } = render(
      <PrintPage paper="a4">
        <p>x</p>
      </PrintPage>,
    );
    expect(container.firstElementChild?.className).not.toContain('print:hidden');
  });
});

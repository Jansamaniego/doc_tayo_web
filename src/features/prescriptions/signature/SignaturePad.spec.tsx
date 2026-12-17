import { I18nProvider } from '@lingui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';

import { i18n } from '@/i18n/index.ts';

import { SignaturePad } from './SignaturePad.tsx';

const DRAWN = 'data:image/png;base64,DRAWN';
const calls: string[] = [];

// jsdom has no canvas: a stand-in that records what is drawn and gives a fixed picture.
beforeEach(() => {
  calls.length = 0;
  // jsdom has no PointerEvent: a mouse event stands in, with the same coordinates.
  Object.defineProperty(globalThis, 'PointerEvent', { value: MouseEvent, configurable: true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        beginPath: () => calls.push('beginPath'),
        moveTo: () => calls.push('moveTo'),
        lineTo: () => calls.push('lineTo'),
        stroke: () => calls.push('stroke'),
        clearRect: () => calls.push('clearRect'),
        arc: () => calls.push('arc'),
        fill: () => calls.push('fill'),
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(DRAWN);
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, 'PointerEvent');
  vi.restoreAllMocks();
});

function show(onChange = vi.fn()) {
  const view = render(
    <I18nProvider i18n={i18n}>
      <SignaturePad onChange={onChange} />
    </I18nProvider>,
  );
  const canvas = view.container.querySelector('canvas');
  if (!canvas) throw new Error('no canvas');
  return { ...view, canvas, onChange };
}

describe('SignaturePad', () => {
  it('has a labelled drawing area and a Clear button', () => {
    show();
    expect(screen.getByText('Draw your signature here')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Drawing area for your signature' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
  });

  it('draws a stroke and gives the picture when the pen is lifted', () => {
    const { canvas, onChange } = show();
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 30, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 30, clientY: 20, pointerId: 1 });
    expect(calls).toContain('lineTo');
    expect(onChange).toHaveBeenLastCalledWith(DRAWN);
  });

  it('does not draw while the pen is up', () => {
    const { canvas, onChange } = show();
    fireEvent.pointerMove(canvas, { clientX: 30, clientY: 20, pointerId: 1 });
    expect(calls).not.toContain('lineTo');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('counts a dot as a drawing', () => {
    const { canvas, onChange } = show();
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(DRAWN);
  });

  it('ends the stroke when the pointer is cancelled', () => {
    const { canvas, onChange } = show();
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerCancel(canvas, { pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 50, pointerId: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('clears the drawing and says there is none', async () => {
    const { canvas, onChange } = show();
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(calls).toContain('clearRect');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('has no accessibility violations', async () => {
    const { container } = show();
    expect(await axe(container)).toHaveNoViolations();
  });
});

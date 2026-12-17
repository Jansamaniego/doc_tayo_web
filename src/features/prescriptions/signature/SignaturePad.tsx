import { useLingui } from '@lingui/react/macro';
import { useRef, type PointerEvent } from 'react';

import { Button } from '@/design-system/components/button.tsx';

/** The drawing's own size in pixels: the API takes 100 to 2 000 by 30 to 1 000. */
const WIDTH = 600;
const HEIGHT = 200;
const LINE = 3;

/**
 * A drawing area for a finger, a pen or a mouse. It gives the picture (a PNG with a transparent
 * background) each time a stroke ends, or `null` after **Clear**. Drawing needs a dragging motion, so
 * the dialog also offers a picture to upload, which a keyboard or a single pointer can use.
 */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const { t } = useLingui();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  function point(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const rect = event.currentTarget.getBoundingClientRect();
    // The drawing is scaled to the page's width: turn the pointer's place back into drawing pixels.
    const scaleX = rect.width > 0 ? WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? HEIGHT / rect.height : 1;
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  function start(event: PointerEvent<HTMLCanvasElement>): void {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    drawing.current = true;
    // Keeps the stroke going when the pen leaves the drawing. jsdom has no pointer capture.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const { x, y } = point(event);
    context.lineWidth = LINE;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#000000';
    context.fillStyle = '#000000';
    // A dot is a drawing too.
    context.beginPath();
    context.arc(x, y, LINE / 2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x, y);
  }

  function move(event: PointerEvent<HTMLCanvasElement>): void {
    if (!drawing.current) return;
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.stroke();
  }

  function end(): void {
    if (!drawing.current) return;
    drawing.current = false;
    if (canvas.current) onChange(canvas.current.toDataURL('image/png'));
  }

  function clear(): void {
    drawing.current = false;
    canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT);
    onChange(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <p>{t`Draw your signature here`}</p>
      <div role="img" aria-label={t`Drawing area for your signature`}>
        <canvas
          ref={canvas}
          aria-hidden="true"
          width={WIDTH}
          height={HEIGHT}
          className="h-auto w-full max-w-xl touch-none rounded-md border-2 border-control bg-surface"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
      <div>
        <Button type="button" variant="secondary" onClick={clear}>
          {t`Clear`}
        </Button>
      </div>
    </div>
  );
}

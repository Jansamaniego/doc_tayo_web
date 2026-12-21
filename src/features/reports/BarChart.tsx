import { useLingui } from '@lingui/react/macro';
import { useId } from 'react';

export interface Bar {
  key: string;
  label: string;
  value: number;
}

const SLOT = 10;
/** Keeps a handful of columns from becoming slabs. */
const MIN_SLOTS = 12;

/**
 * One series as bars: columns for days or months, rows for named groups. Drawn with SVG attributes (no
 * styles, for the CSP) and hidden from screen readers: the table beside it holds every number.
 */
export function BarChart({
  title,
  bars,
  over,
}: {
  title: string;
  bars: Bar[];
  over: 'time' | 'names';
}) {
  const { t } = useLingui();
  const titleId = useId();
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  const highest = Math.max(0, ...bars.map((bar) => bar.value));

  return (
    <figure
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-divider bg-surface p-4"
    >
      <figcaption id={titleId} className="font-bold">
        {title}
      </figcaption>
      {over === 'time' ? (
        <div aria-hidden="true" className="flex flex-col gap-1 text-small text-ink-secondary">
          <p>{t`Highest: ${highest}`}</p>
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${String(Math.max(MIN_SLOTS, bars.length) * SLOT)} 100`}
            preserveAspectRatio="none"
            className="h-40 w-full border-b border-control fill-primary"
          >
            {bars.map(({ key, label, value }, index) =>
              value === 0 ? null : (
                <rect
                  key={key}
                  x={index * SLOT + 1}
                  y={100 - (value / max) * 100}
                  width={SLOT - 2}
                  height={(value / max) * 100}
                >
                  <title>{`${label}: ${String(value)}`}</title>
                </rect>
              ),
            )}
          </svg>
          <p className="flex justify-between gap-3">
            <span className="whitespace-nowrap">{bars[0]?.label}</span>
            <span className="whitespace-nowrap">{bars.at(-1)?.label}</span>
          </p>
        </div>
      ) : (
        <ul aria-hidden="true" className="flex flex-col gap-3">
          {bars.map(({ key, label, value }) => (
            <li key={key} className="flex flex-col gap-1">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{label}</span>
                <span className="font-semibold">{value}</span>
              </span>
              <svg aria-hidden="true" className="h-3 w-full fill-primary">
                {value > 0 && (
                  <rect width={`${String((value / max) * 100)}%`} height="100%" rx="4">
                    <title>{`${label}: ${String(value)}`}</title>
                  </rect>
                )}
              </svg>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

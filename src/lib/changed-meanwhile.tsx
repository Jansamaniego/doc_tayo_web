import { useLingui } from '@lingui/react/macro';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

export interface OtherChange {
  key: string;
  label: string;
  /** What it was when the form opened, and what it is now, in words. */
  was: string;
  is: string;
  /** The person changed it too, to something else: their value is on the form. */
  alsoMine: boolean;
}

/** "Someone else saved first": what they changed, so that nothing is overwritten unseen. */
export function ChangedMeanwhile({
  title,
  changes,
  unchanged,
}: {
  title: string;
  changes: OtherChange[];
  /** Said when the record changed in none of the things listed here. */
  unchanged: string;
}) {
  const { t } = useLingui();
  const headingId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [changes]);

  return (
    <div
      ref={ref}
      role="alert"
      aria-labelledby={headingId}
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-lg border-2 border-warning-border bg-warning-bg p-4"
    >
      <h2 id={headingId} className="flex items-start gap-3 text-h3">
        <TriangleAlert aria-hidden="true" className="mt-1 size-6 shrink-0 text-warning" />
        {title}
      </h2>
      {changes.length === 0 ? (
        <p>{unchanged}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {changes.map(({ key, label, was, is, alsoMine }) => (
              <li key={key} className="whitespace-pre-wrap break-words">
                {`${label}: ${was} → ${is}`}
                {alsoMine && (
                  <strong className="block">
                    {t`You also changed this: your value is kept. Check it.`}
                  </strong>
                )}
              </li>
            ))}
          </ul>
          <p>{t`Your changes are still in the form. Check it, then press Save again.`}</p>
        </>
      )}
    </div>
  );
}

import { useLingui } from '@lingui/react/macro';
import { useId, useState } from 'react';

import { Button } from '@/design-system/components/button.tsx';

import type { NotSavedText } from './use-consultation-writes.ts';

/** What was typed when the consultation was signed or voided meanwhile (P10-10), to copy elsewhere. */
export function NotSavedBox({
  entries,
  onAmend,
}: {
  entries: NotSavedText[];
  /** Given when the person may amend a signed consultation: starts one with this text. */
  onAmend?: ((text: string) => void) | undefined;
}) {
  const { t } = useLingui();
  const headingId = useId();
  const [copied, setCopied] = useState(false);
  const text = entries.map(({ label, text: typed }) => `${label}:\n${typed}`).join('\n\n');

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // No clipboard here (an old browser, or not https): the text stays on screen to copy by hand.
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-lg border-2 border-warning-border bg-warning-bg p-4"
    >
      <h2 id={headingId} className="text-h3">
        {t`Not saved: this consultation was signed or voided`}
      </h2>
      <p>{t`It can no longer change. Copy what you typed to keep it, for example for an amendment.`}</p>
      <ul className="flex flex-col gap-3">
        {entries.map(({ label, text: typed }, index) => (
          <li key={index} className="flex flex-col gap-1">
            <span className="font-semibold">{label}</span>
            <span className="whitespace-pre-wrap break-words">{typed}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => void copy()}>
          {t`Copy text`}
        </Button>
        {onAmend && (
          <Button
            variant="secondary"
            onClick={() => {
              onAmend(text);
            }}
          >
            {t`Add an amendment`}
          </Button>
        )}
        {copied && <span role="status">{t`Copied`}</span>}
      </div>
    </section>
  );
}

import { Trans } from '@lingui/react/macro';
import { Stethoscope } from 'lucide-react';
import type { ReactNode } from 'react';

import { LanguageSelect } from '@/features/language/LanguageSelect.tsx';
import { usePageTitle } from '@/lib/use-page-title.ts';

// A brand name is not translated.
const PRODUCT_NAME = 'DocTayo';

/** Soft teal and coral shapes on the green panel: decoration only, drawn in the accent roles. */
function BrandShapes() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 400"
      className="pointer-events-none absolute -right-24 -bottom-24 hidden size-96 opacity-60 lg:block"
    >
      <circle cx="260" cy="260" r="140" className="fill-accent-cool" />
      <circle cx="120" cy="300" r="70" className="fill-accent-warm" />
      <rect x="200" y="60" width="96" height="96" rx="28" className="fill-accent-green" />
    </svg>
  );
}

/**
 * The frame of every page before sign-in. From 64em a green brand panel (40%) sits beside the form;
 * below that a short band with the name sits above it.
 */
export function AuthPage({ title, children }: { title?: string; children: ReactNode }) {
  usePageTitle(title ? `${title} · ${PRODUCT_NAME}` : PRODUCT_NAME);
  return (
    <div className="flex min-h-screen flex-col bg-page lg:flex-row">
      <header className="relative flex flex-col gap-8 overflow-hidden bg-primary px-page-x py-4 text-on-primary lg:w-2/5 lg:p-16">
        <div className="flex items-center gap-3 text-h3 font-bold lg:text-h2">
          <span className="flex size-12 items-center justify-center rounded-lg bg-surface text-primary">
            <Stethoscope aria-hidden="true" className="size-7" />
          </span>
          {PRODUCT_NAME}
        </div>
        <p className="relative hidden max-w-sm text-h2 font-bold lg:block">
          <Trans>Care runs smoother when the front desk and the doctor see the same day.</Trans>
        </p>
        <BrandShapes />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 justify-center px-page-x py-12 outline-none lg:items-center"
      >
        <div className="flex w-full max-w-md flex-col gap-6">
          {title && <h1>{title}</h1>}
          {children}
          <LanguageSelect />
        </div>
      </main>
    </div>
  );
}

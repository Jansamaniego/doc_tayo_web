import type { ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

export interface PrintPageProps {
  /** Paper size per template. The real sizes and required fields wait for a clinic's doctor and accountant (plan.md Q15). */
  paper: 'a4' | 'a5' | 'letter' | 'half-letter';
  header?: ReactNode;
  footer?: ReactNode;
  /** Names the page for a screen reader when a document has several ("Page 2 of 3"). */
  label?: string | undefined;
  children: ReactNode;
}

const PAPER_CLASS = {
  a4: 'print-a4',
  a5: 'print-a5',
  letter: 'print-letter',
  'half-letter': 'print-half-letter',
} as const;

/**
 * One printed page: a box of the paper's exact size (index.css) with a header at the top, the body in
 * the middle and a footer at the foot. On paper its padding is the page margin. The app chrome (AppShell)
 * hides itself when printing. Printed documents are templates and are never labelled as official receipts.
 */
export function PrintPage({ paper, header, footer, label, children }: PrintPageProps) {
  return (
    <div
      className={cn(
        'print-sheet flex flex-col bg-surface shadow-md print:shadow-none',
        PAPER_CLASS[paper],
      )}
      {...(label ? { role: 'group', 'aria-label': label } : {})}
    >
      {header && <header>{header}</header>}
      <div className="min-h-0 flex-1">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  );
}

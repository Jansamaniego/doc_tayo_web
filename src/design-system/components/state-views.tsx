import { useLingui } from '@lingui/react/macro';
import {
  CalendarDays,
  ChartColumn,
  FileText,
  Inbox,
  Search,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

import { Button } from './button.tsx';

const TOPICS = {
  calendar: CalendarDays,
  people: Users,
  chart: ChartColumn,
  document: FileText,
  search: Search,
  list: Inbox,
} as const;

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** Only pass an action the person is allowed to take. */
  action?: ReactNode;
  /** The picture: what the empty place is for. Default `list`. */
  topic?: keyof typeof TOPICS;
}

export function EmptyState({ title, description, action, topic = 'list' }: EmptyStateProps) {
  const Icon = TOPICS[topic];
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-control px-6 py-12 text-center">
      <span
        data-illustration
        aria-hidden="true"
        className="inline-flex size-16 items-center justify-center rounded-full bg-accent-cool text-on-accent-cool"
      >
        <Icon aria-hidden="true" className="size-8" />
      </span>
      <p className="text-h3 font-bold">{title}</p>
      {description && <p className="max-w-reading text-ink-secondary">{description}</p>}
      {action}
    </div>
  );
}

export interface LoadingStateProps {
  /** For example "Loading branches…". Always read out; shown after 1 second to avoid flicker. */
  label: string;
  /** The shape of what is coming: a list (default), a record or a form. */
  variant?: 'list' | 'record' | 'form';
  /** Rows of a list. */
  rows?: number;
}

const BLOCK = 'animate-pulse rounded-md bg-subtle';

function Skeleton({
  variant,
  rows,
}: {
  variant: NonNullable<LoadingStateProps['variant']>;
  rows: number;
}) {
  if (variant === 'record') {
    return (
      <div data-skeleton="record" aria-hidden="true" className="flex flex-col gap-4">
        <div className={cn(BLOCK, 'h-10 w-2/3')} />
        <div className={cn(BLOCK, 'h-6 w-1/3')} />
        <div className={cn(BLOCK, 'h-40')} />
        <div className={cn(BLOCK, 'h-28')} />
      </div>
    );
  }
  if (variant === 'form') {
    return (
      <div data-skeleton="form" aria-hidden="true" className="flex flex-col gap-6">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2">
            <div className={cn(BLOCK, 'h-6 w-40')} />
            <div className={cn(BLOCK, 'h-12')} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div data-skeleton="list" aria-hidden="true" className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} data-testid="skeleton-row" className={cn(BLOCK, 'h-12')} />
      ))}
    </div>
  );
}

/** The shape of the page while it loads (no spinner: that is for buttons). */
export function LoadingState({ label, variant = 'list', rows = 3 }: LoadingStateProps) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3">
      <span className={cn('text-ink-secondary', !visible && 'sr-only')}>{label}</span>
      <Skeleton variant={variant} rows={rows} />
    </div>
  );
}

export interface ErrorStateProps {
  message: string;
  onRetry?: (() => void) | undefined;
  /** The API's request id: lets support find the failure in the logs. */
  requestId?: string | undefined;
}

export function ErrorState({ message, onRetry, requestId }: ErrorStateProps) {
  const { t } = useLingui();
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    if (!requestId) return;
    await navigator.clipboard.writeText(requestId);
    setCopied(true);
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-lg border-2 border-danger-border bg-danger-bg p-6"
    >
      <p className="flex items-start gap-3 font-semibold">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-danger" />
        <span>{message}</span>
      </p>
      {requestId && (
        <details>
          <summary className="min-h-target cursor-pointer py-2 font-semibold text-link">{t`Details for support`}</summary>
          <div className="flex flex-wrap items-center gap-3 py-2">
            <p className="[overflow-wrap:anywhere]">{t`Reference: ${requestId}`}</p>
            <Button variant="secondary" onClick={() => void copy()}>
              {t`Copy`}
            </Button>
            <span aria-live="polite">{copied && t`Copied`}</span>
          </div>
        </details>
      )}
      {onRetry && (
        <div>
          <Button onClick={onRetry}>{t`Try again`}</Button>
        </div>
      )}
    </div>
  );
}

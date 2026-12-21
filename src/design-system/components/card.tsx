import { createElement, type ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

// One border, the large radius, no shadow on the page (plans/17-ui-revamp.md §2.4).
const BOX = 'flex flex-col rounded-lg border border-divider bg-surface';
const PAD_X = 'px-card md:px-card-wide';

/**
 * A container. With `href` the whole card is one link (keyboard focus shows the focus ring). With
 * `padded` the content sits straight inside, for a card without CardHeader / CardBody.
 */
export function Card({
  children,
  href,
  padded = false,
  className,
}: {
  children: ReactNode;
  href?: string;
  padded?: boolean;
  className?: string;
}) {
  const content = padded ? <div className="p-card md:p-card-wide">{children}</div> : children;
  if (href) {
    return (
      <a
        href={href}
        className={cn(
          BOX,
          'no-underline transition-colors hover:border-primary hover:bg-hover active:bg-selected',
          className,
        )}
      >
        {content}
      </a>
    );
  }
  return <div className={cn(BOX, className)}>{content}</div>;
}

export interface CardHeaderProps {
  title: string;
  /** The page chooses the level so the heading outline stays correct. Default 3. */
  headingLevel?: 2 | 3 | 4;
  action?: ReactNode;
}

export function CardHeader({ title, headingLevel = 3, action }: CardHeaderProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3 pt-card md:pt-card-wide', PAD_X)}>
      {createElement(`h${headingLevel}`, { className: 'text-h3 font-bold' }, title)}
      {action}
    </div>
  );
}

export function CardBody({ children }: { children: ReactNode }) {
  return <div className={cn('py-4', PAD_X)}>{children}</div>;
}

export function CardFooter({ children }: { children: ReactNode }) {
  return (
    <div className={cn('border-t border-divider py-3 text-small text-ink-muted', PAD_X)}>
      {children}
    </div>
  );
}

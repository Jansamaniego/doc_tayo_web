import type { ReactNode } from 'react';

import { cn } from '@/lib/cn.ts';

const WIDTH = {
  content: 'max-w-content',
  reading: 'max-w-reading',
  form: 'max-w-form',
} as const;

/**
 * A page's column: lists are `content` wide, records `reading`, forms `form`. Left-aligned in the
 * main area, with the same distance between every section (plans/17-ui-revamp.md §2.4).
 */
export function PageLayout({
  width,
  children,
}: {
  width: keyof typeof WIDTH;
  children: ReactNode;
}) {
  return <div className={cn('flex w-full flex-col gap-section', WIDTH[width])}>{children}</div>;
}

import { cn } from '@/lib/cn.ts';

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

// Every pair is at least 8.9:1 (pairings.ts). The tint is decoration: the name is always written next to it.
const TINTS = [
  'bg-accent-green text-on-accent-green',
  'bg-accent-cool text-on-accent-cool',
  'bg-accent-warm text-on-accent-warm',
] as const;

const SIZES = { sm: 'size-8 text-small', md: 'size-10', lg: 'size-14 text-h3' } as const;

/** A stable small number from the person's id, so their tint does not change when they rename. */
function tintOf(key: string): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return TINTS[hash % TINTS.length] ?? TINTS[0];
}

/** Initials only (no photos at first). Decorative: the name is always written next to it. */
export function Avatar({
  name,
  id,
  size = 'md',
}: {
  name: string;
  /** The person's id picks the tint; without it the name does. */
  id?: string;
  size?: keyof typeof SIZES;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
        SIZES[size],
        tintOf(id ?? name),
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

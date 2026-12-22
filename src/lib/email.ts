/** Name, @, a domain with a dot: enough to catch a typing slip on blur. The server decides the rest. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

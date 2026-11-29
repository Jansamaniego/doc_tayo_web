/** An address with the parts that are set, in the order given. */
export function viewHref(path: string, search: Record<string, string | undefined>): string {
  const query = new URLSearchParams(
    Object.entries(search).filter((entry): entry is [string, string] => entry[1] !== undefined),
  ).toString();
  return query === '' ? path : `${path}?${query}`;
}

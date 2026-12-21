import { describe, expect, it } from 'vitest';

import { Route } from './components-gallery.tsx';

/** What the router reads from the address. */
const read = (search: Record<string, unknown>): unknown => {
  const validate = Route.options.validateSearch;
  if (typeof validate !== 'function') throw new Error('validateSearch is not a function');
  return validate(search);
};

describe('the component gallery’s address', () => {
  it('shows every section when none is named', () => {
    expect(read({})).toEqual({ section: 'all' });
  });

  it('reads every value as text, as the router turns "1" into a number', () => {
    expect(read({ section: 'buttons', story: 7, stretch: 1, bare: '1' })).toEqual({
      section: 'buttons',
      story: '7',
      stretch: '1',
      bare: '1',
    });
  });
});

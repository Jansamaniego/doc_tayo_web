import { describe, expect, it } from 'vitest';

import { Route } from './components-gallery.tsx';

/** What the router reads from the address, through the Standard Schema interface it uses. */
const read = async (search: Record<string, unknown>): Promise<unknown> => {
  const schema = Route.options.validateSearch;
  if (!schema || !('~standard' in schema)) throw new Error('validateSearch is not a schema');
  const result = await schema['~standard'].validate(search);
  if (result.issues) throw new Error('the search was refused');
  return result.value;
};

describe('the component gallery’s address', () => {
  it('shows every section when none is named', async () => {
    expect(await read({})).toEqual({ section: 'all' });
  });

  it('reads every value as text, as the router turns "1" into a number', async () => {
    expect(await read({ section: 'buttons', story: 7, stretch: 1, bare: '1' })).toEqual({
      section: 'buttons',
      story: '7',
      stretch: '1',
      bare: '1',
    });
  });
});

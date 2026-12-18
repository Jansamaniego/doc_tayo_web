import { afterEach, describe, expect, it, vi } from 'vitest';

import { z } from './zod.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

// The Content-Security-Policy has no 'unsafe-eval': a validator compiled with `new Function` would be a
// violation even when zod catches it.
describe('z: the validators of src/lib/zod.ts', () => {
  it('validates without compiling code at run time', () => {
    const compile = vi.spyOn(globalThis, 'Function');
    const schema = z.object({ name: z.string(), tags: z.array(z.string()) });
    for (let index = 0; index < 50; index += 1) {
      expect(schema.safeParse({ name: 'a', tags: ['b'] }).success).toBe(true);
      expect(schema.safeParse({ name: 1 }).success).toBe(false);
    }
    expect(compile).not.toHaveBeenCalled();
  });
});

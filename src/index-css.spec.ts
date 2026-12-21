import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

// Global type rules of plans/17-ui-revamp.md §2.5. Vitest does not run CSS, so the rules are read.
describe('src/index.css', () => {
  it('balances headings so a title never leaves one word alone on its last line', async () => {
    const css = await readFile('src/index.css', 'utf8');
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*\{\s*text-wrap:\s*balance;/);
  });

  it('has a .num class with tabular figures that never wraps, for times, amounts and counts', async () => {
    const css = await readFile('src/index.css', 'utf8');
    const rule = /\.num\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/font-variant-numeric:\s*tabular-nums;/);
    expect(rule).toMatch(/white-space:\s*nowrap;/);
  });
});

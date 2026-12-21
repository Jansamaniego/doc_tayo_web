import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

import { generateTokens } from './generate.ts';
import { resolveTokenValue } from './resolve.ts';
import tokens from './tokens.json';

describe('generated token files', () => {
  it('src/design-system/tokens/tokens.css is exactly what tokens.json generates', async () => {
    const committed = await readFile('src/design-system/tokens/tokens.css', 'utf8');
    expect(committed).toBe(generateTokens(tokens).css);
  });

  it('src/design-system/tokens/tokens.ts is exactly what tokens.json generates', async () => {
    const committed = await readFile('src/design-system/tokens/tokens.ts', 'utf8');
    expect(committed).toBe(generateTokens(tokens).ts);
  });

  it('is deterministic', () => {
    expect(generateTokens(tokens)).toEqual(generateTokens(tokens));
  });
});

function allReferences(node: unknown, found: string[] = []): string[] {
  if (typeof node === 'string') {
    for (const match of node.matchAll(/\{([^}]+)\}/g)) found.push(match[1] ?? '');
  } else if (node && typeof node === 'object') {
    for (const child of Object.values(node)) allReferences(child, found);
  }
  return found;
}

describe('tokens.json integrity (no orphans)', () => {
  it('every {reference} points at a token that exists', () => {
    const references = allReferences(tokens);
    expect(references.length).toBeGreaterThan(30);
    for (const reference of references) {
      expect(() => resolveTokenValue(reference), reference).not.toThrow();
    }
  });

  it('generated CSS has no duplicate variable names and no unresolved references', () => {
    const { css } = generateTokens(tokens);
    const names = [...css.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]);
    expect(new Set(names).size).toBe(names.length);
    // A leftover reference looks like {palette.green.700}: no spaces, dots between words.
    expect(css).not.toMatch(/\{[\w-]+(\.[\w-]+)+\}/);
  });

  it('generated CSS marks itself as generated and turns Tailwind default colours off', () => {
    const { css } = generateTokens(tokens);
    expect(css).toMatch(/GENERATED/);
    expect(css).toContain('--color-*: initial;');
  });
});

describe('the numbers the plan fixes', () => {
  const rem = (value: string): number => Number(value.replace('rem', ''));

  it('body text is 18 px (1.125 rem) and nothing is smaller than 16 px (1 rem)', () => {
    expect(rem(tokens.text.body.size)).toBe(1.125);
    for (const [name, style] of Object.entries(tokens.text)) {
      expect(rem(style.size), name).toBeGreaterThanOrEqual(1);
    }
  });

  it('uses the plan type scale', () => {
    expect(tokens.text.display.size).toBe('2.5rem');
    expect(tokens.text.h1.size).toBe('2rem');
    expect(tokens.text.h2.size).toBe('1.625rem');
    expect(tokens.text.h3.size).toBe('1.375rem');
    expect(tokens.text['body-lg'].size).toBe('1.25rem');
    expect(tokens.text.small.size).toBe('1rem');
  });

  it('line height is about 1.5 for body text and no weight is lighter than regular', () => {
    expect(Number(tokens.text.body.lineHeight)).toBe(1.5);
    for (const [name, style] of Object.entries(tokens.text)) {
      expect(Number(style.weight), name).toBeGreaterThanOrEqual(400);
    }
  });

  it('controls are at least 44 px high (2.75 rem), 48 px by default', () => {
    expect(rem(tokens.size['control-sm'])).toBeGreaterThanOrEqual(2.75);
    expect(tokens.size['control-md']).toBe('3rem');
    expect(tokens.size['control-lg']).toBe('3.5rem');
    expect(rem(tokens.size['target-min'])).toBe(2.75);
  });

  it('breakpoints are in em so browser zoom triggers the smaller layout', () => {
    expect(tokens.breakpoint).toEqual({ sm: '40em', md: '48em', lg: '64em', xl: '80em' });
  });

  it('print text is in points, from 8 pt up, and reaches the generated files', () => {
    const sizes = Object.entries(tokens.print.text).map(([name, style]) => {
      expect(style.size, name).toMatch(/^[\d.]+pt$/);
      return [name, Number.parseFloat(style.size)] as const;
    });
    expect(Object.fromEntries(sizes)).toEqual({
      title: 11,
      medicine: 10,
      body: 9.5,
      small: 8,
      watermark: 28,
    });
    for (const [name, size] of sizes) {
      if (name !== 'watermark') expect(size, name).toBeGreaterThanOrEqual(8);
    }
    const { css, ts } = generateTokens(tokens);
    for (const name of Object.keys(tokens.print.text)) {
      expect(css).toContain(`--text-print-${name}:`);
      expect(css).toContain(`--text-print-${name}--line-height:`);
    }
    expect(ts).toContain('"printText"');
  });

  it('TV text scales with the viewport and never goes below 16 px', () => {
    for (const [name, value] of Object.entries(tokens.tv.text)) {
      expect(value, name).toMatch(/^clamp\(\s*[\d.]+rem,\s*[\d.]+vh,\s*[\d.]+rem\s*\)$/);
      const min = Number(/clamp\(\s*([\d.]+)rem/.exec(value)?.[1]);
      expect(min, name).toBeGreaterThanOrEqual(1);
    }
  });
});

// Phase 17 P1 (plans/17-ui-revamp.md §2): the revamp foundations.
describe('revamp foundations', () => {
  const { css } = generateTokens(tokens);

  it('names the width limits so max-w-content, max-w-reading and max-w-form exist', () => {
    expect(css).toContain('--container-content: 80rem;');
    expect(css).toContain('--container-reading: 45rem;');
    expect(css).toContain('--container-form: 40rem;');
    expect(css).not.toMatch(/--container-[\w-]+-max:/);
  });

  it('every max-w-* class in src names a width that exists (no class that generates nothing)', async () => {
    const { readdir } = await import('node:fs/promises');
    const files = (await readdir('src', { recursive: true })).filter(
      (file) => /\.tsx?$/.test(file) && !/\.(spec|stories)\.tsx?$/.test(file),
    );
    // Tailwind's own max-width keywords and its default --container-* scale.
    const builtIn = new Set(
      'none full screen min max fit prose px 3xs 2xs xs sm md lg xl 2xl 3xl 4xl 5xl 6xl 7xl'.split(
        ' ',
      ),
    );
    const containers = new Set([...css.matchAll(/--container-([\w-]+):/g)].map((m) => m[1]));
    const unknown: string[] = [];
    for (const file of files) {
      const source = await readFile(`src/${file}`, 'utf8');
      for (const [, name = ''] of source.matchAll(/\bmax-w-([a-z][\w-]*)/g)) {
        if (!builtIn.has(name) && !containers.has(name)) unknown.push(`${file}: max-w-${name}`);
      }
    }
    expect(unknown).toEqual([]);
  });

  it('adds the teal accent ramp', () => {
    expect(tokens.palette.teal).toEqual({
      '50': { $value: '#F0F8F9' },
      '100': { $value: '#E3F3F5' },
      '200': { $value: '#C3E5EA' },
      '300': { $value: '#94CFD8' },
      '400': { $value: '#5FB2BF' },
      '500': { $value: '#3E8E9C' },
      '600': { $value: '#2A7583' },
      '700': { $value: '#1B5E6B' },
      '800': { $value: '#134650' },
      '900': { $value: '#0E3840' },
    });
  });

  it('adds the accent and tint roles on the agreed palette steps', () => {
    expect(resolveTokenValue('color.accent-cool')).toBe('#E3F3F5');
    expect(resolveTokenValue('color.on-accent-cool')).toBe('#0E3840');
    expect(resolveTokenValue('color.accent-warm')).toBe('#FFE4DD');
    expect(resolveTokenValue('color.on-accent-warm')).toBe('#6A2919');
    expect(resolveTokenValue('color.accent-green')).toBe('#DCF3E3');
    expect(resolveTokenValue('color.on-accent-green')).toBe('#12452B');
    expect(resolveTokenValue('color.surface-tint-green')).toBe('#F0FAF3');
    expect(resolveTokenValue('color.surface-tint-cool')).toBe('#F0F8F9');
    expect(resolveTokenValue('color.surface-tint-warm')).toBe('#FFF4F1');
    expect(css).toContain('--color-accent-cool: #E3F3F5;');
  });

  it('emits the named layout spacing (usable as px-page-x, gap-section, p-card ...)', () => {
    expect(css).toContain('--spacing-page-x: 1rem;');
    expect(css).toContain('--spacing-page-x-wide: 2rem;');
    expect(css).toContain('--spacing-page-y: 1.5rem;');
    expect(css).toContain('--spacing-page-y-wide: 2rem;');
    expect(css).toContain('--spacing-section: 2rem;');
    expect(css).toContain('--spacing-card: 1rem;');
    expect(css).toContain('--spacing-card-wide: 1.5rem;');
    expect(css).toContain('--spacing-field: 1.5rem;');
  });

  it('keeps every layout spacing value on the 4 px grid', () => {
    for (const [name, value] of Object.entries(tokens.layout)) {
      expect((Number(value.replace('rem', '')) * 16) % 4, name).toBe(0);
    }
  });

  it('emits all motion durations and the standard easing', () => {
    expect(css).toContain('--duration-fast: 150ms;');
    expect(css).toContain('--duration-base: 200ms;');
    expect(css).toContain('--duration-slow: 250ms;');
    expect(css).toContain('--ease-standard: cubic-bezier(0.2, 0, 0, 1);');
    expect(css).toContain('--default-transition-duration: 150ms;');
  });
});

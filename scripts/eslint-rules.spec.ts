import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// The spacing rule of plans/17-ui-revamp.md §2.3: 4 px base, 8 px rhythm, no one-off values.
const eslint = new ESLint({ cwd: process.cwd() });

async function spacingErrors(className: string, filePath = 'src/features/home/HomePage.tsx') {
  const code = `export const box = ${JSON.stringify(className)};\nexport const tpl = \`${className}\`;\n`;
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((message) => message.message.includes('spacing scale'));
}

describe('the spacing lint rule', () => {
  it.each([
    'p-5',
    'md:px-5',
    'pt-5',
    'gap-10',
    'py-10',
    'space-y-5',
    '-mt-5',
    'gap-1.5',
    'px-2.5',
    'gap-x-0.5',
    'p-[13px]',
    'mt-[3px]',
  ])('rejects %s', async (className) => {
    expect(await spacingErrors(`flex ${className} text-body`)).toHaveLength(2);
  });

  it.each([
    'p-4 md:p-6 gap-3 gap-8 py-12 px-1 space-y-2 mt-0.5 -mb-0.5 size-5 h-10 w-10 left-2.5',
    'max-w-[calc(100vw-2rem)] text-h1 px-page-x gap-section p-card',
  ])('accepts %s', async (className) => {
    expect(await spacingErrors(className)).toEqual([]);
  });

  it('does not apply to printed documents, which are laid out in points', async () => {
    expect(
      await spacingErrors('pt-1.5 gap-1.5', 'src/features/prescriptions/print/SheetPage.tsx'),
    ).toEqual([]);
  });

  it('does not apply to the TV display, which scales with the screen', async () => {
    expect(
      await spacingErrors('px-[3vw] gap-[2vh]', 'src/design-system/tv/tv-display.tsx'),
    ).toEqual([]);
  });
}, 60_000);

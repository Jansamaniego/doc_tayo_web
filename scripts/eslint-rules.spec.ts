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

describe('the hard-coded text rule', () => {
  async function textErrors(code: string) {
    const [result] = await eslint.lintText(code, {
      filePath: 'src/design-system/components/text-fields.tsx',
    });
    return (result?.messages ?? []).filter((message) => message.message.includes('hard-coded'));
  }

  it('rejects words outside <Trans>', async () => {
    expect(await textErrors('export const a = <p>Show password</p>;\n')).toHaveLength(1);
  });

  it('accepts words inside <Trans>, also inside an element within it (one message, "Show <0>password</0>")', async () => {
    expect(
      await textErrors(
        'import { Trans } from \'@lingui/react/macro\';\nexport const a = <Trans>Show <span className="sr-only">password</span></Trans>;\n',
      ),
    ).toEqual([]);
  });
}, 60_000);

// Q12 of plans/17-ui-revamp.md: an accent or tint is decoration, never a button or a status.
describe('the accent-on-Button rule', () => {
  async function accentErrors(code: string) {
    const [result] = await eslint.lintText(
      `import { Button } from '@/design-system/components/button.tsx';\n${code}`,
      { filePath: 'src/features/home/HomePage.tsx' },
    );
    return (result?.messages ?? []).filter((message) => message.message.includes('accent'));
  }

  it.each([
    'export const a = <Button className="bg-accent-cool text-on-accent-cool" />;\n',
    'export const a = <Button className={"md:bg-accent-warm"} />;\n',
    'export const a = <Button className={`w-full bg-surface-tint-green`} />;\n',
  ])('rejects an accent or tint class on a Button: %s', async (code) => {
    expect(await accentErrors(code)).toHaveLength(1);
  });

  it('accepts an accent on other elements, and plain classes on a Button', async () => {
    expect(
      await accentErrors(
        'export const a = <span className="bg-accent-cool text-on-accent-cool" />;\nexport const b = <Button className="w-full" />;\n',
      ),
    ).toEqual([]);
  });
}, 60_000);

describe('the no-shadow-on-a-page rule', () => {
  async function shadowErrors({ className, filePath }: { className: string; filePath: string }) {
    const code = `export const box = ${JSON.stringify(className)};\n`;
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? []).filter((message) => message.message.includes('shadow'));
  }

  it.each([
    'src/features/staff/members/MemberDetailPage.tsx',
    'src/app/NotFoundPage.tsx',
    'src/routes/_app/account.tsx',
  ])('rejects a hand-made shadowed card in %s', async (filePath) => {
    expect(
      await shadowErrors({ className: 'rounded-lg border bg-surface p-6 shadow-1', filePath }),
    ).toHaveLength(1);
  });

  it('leaves the design system its shadows (menus, popovers, dialogs)', async () => {
    expect(
      await shadowErrors({
        className: 'z-50 rounded-lg bg-surface shadow-1',
        filePath: 'src/design-system/components/date-fields.tsx',
      }),
    ).toEqual([]);
  });
}, 60_000);

describe('the one-page-header rule', () => {
  async function headingErrors(filePath: string) {
    const code = 'export const a = <h1 className="break-words">Title</h1>;\n';
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? []).filter((message) => message.message.includes('PageHeader'));
  }

  it.each([
    'src/features/admin/users/UsersListPage.tsx',
    'src/features/services/form/NewServicePage.tsx',
  ])('rejects a hand-written page title in %s', async (filePath) => {
    expect(await headingErrors(filePath)).toHaveLength(1);
  });

  it.each([
    'src/features/auth/AuthPage.tsx',
    'src/features/auth/select-clinic.tsx',
    'src/features/home/HomePage.tsx',
    'src/features/appointments/record/AppointmentPage.tsx',
    'src/features/prescriptions/print/PrescriptionPrintPage.tsx',
    'src/features/prescription-public/SharedPrescriptionPage.tsx',
    'src/design-system/patterns/page-header.tsx',
  ])('leaves the pages with a heading of their own alone: %s', async (filePath) => {
    expect(await headingErrors(filePath)).toEqual([]);
  });
}, 60_000);

// plans/16-filipino.md 16.0: every date and number formatter uses the active language's locale
// (`intlLocale()` / `perLocale()` from src/i18n/locale.ts), never one written in place.
describe('the one-formatting-locale rule', () => {
  async function localeErrors({ code, filePath }: { code: string; filePath: string }) {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? []).filter((message) => message.message.includes('intlLocale'));
  }

  it.each([
    'src/lib/money.ts',
    'src/lib/datetime/plain-date.ts',
    'src/design-system/components/date-fields.tsx',
    'src/design-system/tv/tv-display.tsx',
    'src/features/reports/ReportsPage.tsx',
    'src/features/prescriptions/print/PrescriptionPrintPage.tsx',
  ])('rejects a locale written in place in %s', async (filePath) => {
    const code =
      "export const a = new Intl.NumberFormat('en-PH');\nexport const b = new Intl.DateTimeFormat('en');\n";
    expect(await localeErrors({ code, filePath })).toHaveLength(2);
  });

  it('leaves the one locale module alone', async () => {
    const code = "export const a = new Intl.NumberFormat('en-PH');\n";
    expect(await localeErrors({ code, filePath: 'src/i18n/locale.ts' })).toEqual([]);
  });
});

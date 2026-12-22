import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const RESTRICTED_GLOBALS = [
  {
    name: 'fetch',
    message: 'Call the API only through src/api (the typed client). See AGENTS.md.',
  },
  {
    name: 'localStorage',
    message: 'No browser storage outside src/lib/preferences.ts (privacy rule, plan.md §11).',
  },
  {
    name: 'sessionStorage',
    message: 'No browser storage outside src/lib/preferences.ts (privacy rule, plan.md §11).',
  },
];

// Text anywhere inside <Trans> is part of its message (Lingui extracts "Show <0>password</0>").
const JSX_TEXT_SELECTOR =
  "JSXText[value=/[A-Za-z]{2,}/]:not(JSXElement[openingElement.name.name='Trans'] JSXText)";

// Spacing scale (plans/17-ui-revamp.md §2.3): 4 px base, 8 px rhythm. Rejects off-rhythm steps
// (5, 7, 9, 10, 11), half steps in padding and gaps, and arbitrary values. Half-step margins stay
// allowed: they nudge an icon onto the first line of text or overlap a tab's border.
const SPACING_PROPERTY = String.raw`(?:[pm][trblxyse]?|gap(?:-[xy])?|space-[xy])`;
const OFF_SCALE = [
  String.raw`(?:^|[\s:])-?${SPACING_PROPERTY}-(?:5|7|9|10|11)(?=\s|$)`,
  String.raw`(?:^|[\s:])(?:p[trblxyse]?|gap(?:-[xy])?|space-[xy])-\d+\.5(?=\s|$)`,
  String.raw`(?:^|[\s:])-?${SPACING_PROPERTY}-\[`,
].join('|');
const SPACING_MESSAGE =
  'Off the spacing scale: use 1, 2, 3, 4, 6, 8, 12, 16 or a layout token such as p-card (plans/17-ui-revamp.md §2.3).';

// Q12 of plans/17-ui-revamp.md: accents and tints are decoration, never an action or a status.
const ACCENT_ON_BUTTON = String.raw`(?:^|[\s:])[a-z]+-(?:on-)?(?:accent|surface-tint)-`;
const ACCENT_MESSAGE =
  'No accent or tint colour on a Button: accents are decoration only (plans/17-ui-revamp.md Q12).';
const BUTTON_CLASS = "JSXOpeningElement[name.name='Button'] JSXAttribute[name.name='className']";

// plans/16-filipino.md 16.0: dates and numbers follow the chosen language, so no formatter names a
// locale itself. src/i18n/locale.ts is the one place that does.
const LOCALE_MESSAGE =
  'No locale written in place: use intlLocale() or perLocale() from src/i18n/locale.ts (plans/16-filipino.md).';
const LOCALE_SYNTAX = [
  { selector: String.raw`Literal[value=/^[a-z]{2,3}-[A-Z]{2}$/]`, message: LOCALE_MESSAGE },
  {
    selector: String.raw`NewExpression[callee.object.name='Intl'] > Literal:not([value=/^[a-z]{2,3}-[A-Z]{2}$/])`,
    message: LOCALE_MESSAGE,
  },
];

const BASE_SYNTAX = [
  { selector: `${BUTTON_CLASS} Literal[value=/${ACCENT_ON_BUTTON}/]`, message: ACCENT_MESSAGE },
  {
    selector: `${BUTTON_CLASS} TemplateElement[value.raw=/${ACCENT_ON_BUTTON}/]`,
    message: ACCENT_MESSAGE,
  },
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'dangerouslySetInnerHTML is not allowed (XSS).',
  },
  {
    selector: JSX_TEXT_SELECTOR,
    message: 'No hard-coded text: use <Trans> or t`...` from Lingui (plan.md §5.6.1).',
  },
  ...LOCALE_SYNTAX,
];

// §2.4 of plans/17-ui-revamp.md: a card has one border and no shadow on the page. Shadows belong to
// what floats above it (menus, popovers, dialogs), which the design system draws.
const PAGE_SHADOW = String.raw`(?:^|[\s:])shadow-\d(?=\s|$)`;
const SHADOW_MESSAGE =
  'No shadow on a page: use Card (one border, no shadow) from the design system (plans/17-ui-revamp.md §2.4).';
const SHADOW_SYNTAX = [
  { selector: `Literal[value=/${PAGE_SHADOW}/]`, message: SHADOW_MESSAGE },
  { selector: `TemplateElement[value.raw=/${PAGE_SHADOW}/]`, message: SHADOW_MESSAGE },
];

// R2 of plans/17-ui-revamp.md: every page's title comes from PageHeader (title, back, lead, actions).
const HEADING_SYNTAX = [
  {
    selector: "JSXOpeningElement[name.name='h1']",
    message:
      'Use PageHeader for a page title (or CenteredMessage for a message page): plans/17-ui-revamp.md R2.',
  },
];

const SPACING_SYNTAX = [
  { selector: `Literal[value=/${OFF_SCALE}/]`, message: SPACING_MESSAGE },
  { selector: `TemplateElement[value.raw=/${OFF_SCALE}/]`, message: SPACING_MESSAGE },
];

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'playwright-report',
      'test-results',
      'storybook-static',
      'node_modules',
      'src/api/schema.d.ts',
      'src/routeTree.gen.ts',
      'src/design-system/tokens/tokens.ts',
      'src/i18n/locales',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  jsxA11y.flatConfigs.strict,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        projectService: { allowDefaultProject: ['*.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-globals': ['error', ...RESTRICTED_GLOBALS],
      'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...SPACING_SYNTAX],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@date-fns/tz',
              message: 'Only src/lib/datetime converts between UTC and clinic time.',
            },
            {
              name: 'zod',
              message: "Import { z } from '@/lib/zod.ts': it turns off Zod's eval-based JIT (CSP).",
            },
          ],
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  // Plain JS (this file) is not type-checked.
  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
  // The only places that may touch the browser's network or storage or the time-zone library.
  {
    files: ['src/api/**'],
    rules: { 'no-restricted-globals': ['error', ...RESTRICTED_GLOBALS.slice(1)] },
  },
  {
    files: ['src/lib/preferences.ts'],
    rules: { 'no-restricted-globals': ['error', RESTRICTED_GLOBALS[0]] },
  },
  { files: ['src/lib/datetime/**'], rules: { 'no-restricted-imports': 'off' } },
  { files: ['src/lib/zod.ts'], rules: { 'no-restricted-imports': 'off' } },
  // The one module that names a locale (plans/16-filipino.md 16.0).
  {
    files: ['src/i18n/locale.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...BASE_SYNTAX.filter((rule) => !LOCALE_SYNTAX.includes(rule)),
        ...SPACING_SYNTAX,
      ],
    },
  },
  // The design system is feature-agnostic: no features, no API.
  {
    files: ['src/design-system/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features/*', '@/api/*', '@/routes/*', '@/app/*'],
              message: 'design-system must not import from features, api, routes or app.',
            },
          ],
        },
      ],
    },
  },
  // Pages: no shadowed cards and no page title of their own.
  {
    files: ['src/features/**', 'src/app/**', 'src/routes/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...BASE_SYNTAX,
        ...SPACING_SYNTAX,
        ...SHADOW_SYNTAX,
        ...HEADING_SYNTAX,
      ],
    },
  },
  // Pages whose title is part of their own design: the sign-in frame, Home's greeting, the appointment
  // heading that takes focus after an action, and the shared prescription outside the app.
  {
    files: [
      'src/features/auth/AuthPage.tsx',
      'src/features/auth/select-clinic.tsx',
      'src/features/home/HomePage.tsx',
      'src/features/appointments/record/AppointmentPage.tsx',
      'src/features/prescription-public/**',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...SPACING_SYNTAX, ...SHADOW_SYNTAX],
    },
  },
  // Printed documents are laid out in points, and the TV display scales with the screen.
  {
    files: ['src/features/prescriptions/print/**'],
    rules: { 'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...SHADOW_SYNTAX] },
  },
  {
    files: ['src/design-system/tv/**'],
    rules: { 'no-restricted-syntax': ['error', ...BASE_SYNTAX] },
  },
  // Tests, scripts and tool config may use Node, fetch (MSW, Playwright) and literal text.
  {
    files: [
      '**/*.spec.{ts,tsx}',
      '**/*.stories.{ts,tsx}',
      'src/app/ComponentGallery.tsx',
      '.storybook/**',
      'src/test/**',
      'tests/**',
      'scripts/**',
      '*.config.ts',
      'vite.config.ts',
    ],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-syntax': 'off',
      'no-restricted-imports': 'off',
    },
  },
);

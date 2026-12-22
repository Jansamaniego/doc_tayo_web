import { I18nProvider } from '@lingui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { MisconfiguredPage } from '@/app/MisconfiguredPage.tsx';
import { parseEnv } from '@/config/env.ts';
import { activateLocale, i18n } from '@/i18n/index.ts';
import { localeToStart, RELEASED_LOCALES } from '@/i18n/locale.ts';
import { readPreference } from '@/lib/preferences.ts';

import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element.');
const root = createRoot(container);

// The language chosen on this device, if it is released: the first screen waits for its catalogue
// rather than switching under the reader (plans/16-filipino.md Q81).
const language = localeToStart({ saved: readPreference('language'), released: RELEASED_LOCALES });
if (language !== 'en') await activateLocale(language);

// Validate the configuration before anything else: a wrong setting shows a plain page, not a blank screen.
const config = parseEnv(import.meta.env);
if (config.ok) {
  const { App } = await import('@/app/App.tsx');
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} else {
  root.render(
    <I18nProvider i18n={i18n}>
      <MisconfiguredPage invalidKeys={config.invalidKeys} />
    </I18nProvider>,
  );
}

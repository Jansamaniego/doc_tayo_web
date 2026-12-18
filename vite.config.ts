import { lingui } from '@lingui/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

import { buildCsp } from './src/config/csp.ts';

/**
 * The files every visitor loads at startup: the entry, the App chunk it awaits, and everything they import
 * statically. Learned from the finished bundle before Vite writes the preload lists of lazy pages.
 */
function startupFiles(): { plugin: Plugin; has: (file: string) => boolean } {
  const files = new Set<string>();
  return {
    has: (file) => files.has(file),
    plugin: {
      name: 'doctayo:startup-files',
      apply: 'build',
      generateBundle: {
        order: 'pre',
        handler(_options, bundle) {
          const add = (name: string) => {
            const chunk = bundle[name];
            if (chunk?.type !== 'chunk' || files.has(name)) return;
            files.add(name);
            chunk.imports.forEach(add);
          };
          for (const [name, chunk] of Object.entries(bundle)) {
            if (chunk.type !== 'chunk' || !chunk.isEntry) continue;
            add(name);
            // main.tsx awaits the App chunk before it renders anything (scripts/bundle-size.ts).
            chunk.dynamicImports.forEach(add);
          }
        },
      },
    },
  };
}

// Only used by the dev server: Vite injects <style> elements and a react-refresh script.
const DEV_STYLE_NONCE = 'doctayo-dev-only-nonce';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiOrigin = env.VITE_API_ORIGIN ?? 'http://localhost:3000';
  // Report-only until Phase 15 (plan.md §11). Violations fail the e2e tests (tests/e2e/fixtures).
  const productionCsp = buildCsp({ apiOrigin });
  const startup = startupFiles();

  return {
    plugins: [
      tanstackRouter({ target: 'react', autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      lingui({ macroTransform: true }),
      startup.plugin,
    ],
    resolve: {
      alias: [
        { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
        // Radix's scroll lock inserts a <style> element, which the production CSP forbids.
        {
          find: /^react-remove-scroll$/,
          replacement: fileURLToPath(
            new URL('./src/design-system/scroll-lock.tsx', import.meta.url),
          ),
        },
      ],
    },
    build: {
      manifest: true,
      // A lazy page's list of files to fetch in advance leaves out what every visitor already loaded at
      // startup: preloading it again does nothing, and the names cost about 1 kB per route.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                // Every route's own small part (its address, guards and the list of its page's files)
                // loads at startup anyway. As one file instead of one per route, the repeated file names
                // compress together.
                name: 'routes',
                test: (id) => /[\\/]src[\\/]routes[\\/][^?]*$/.test(id),
              },
            ],
          },
        },
      },
      modulePreload: {
        resolveDependencies: (_file, dependencies) =>
          dependencies.filter((dependency) => !startup.has(dependency)),
      },
    },
    html: { cspNonce: DEV_STYLE_NONCE },
    server: {
      port: 5173,
      strictPort: true,
      headers: {
        'Content-Security-Policy-Report-Only': buildCsp({
          apiOrigin,
          dev: { styleNonce: DEV_STYLE_NONCE },
        }),
      },
    },
    preview: {
      port: 4173,
      strictPort: true,
      headers: { 'Content-Security-Policy-Report-Only': productionCsp },
    },
  };
});

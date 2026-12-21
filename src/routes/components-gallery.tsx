import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy } from 'react';

import { NotFoundPage } from '@/app/NotFoundPage.tsx';

// Development and e2e builds only: in a production build `import.meta.env.MODE` is replaced by
// "production", so the gallery and every story are removed from the bundle.
const Gallery =
  import.meta.env.MODE === 'production'
    ? NotFoundPage
    : lazy(async () => {
        const { ComponentGallery } = await import('@/app/ComponentGallery.tsx');
        function Page() {
          const { section, story, stretch, bare } = Route.useSearch();
          return (
            <ComponentGallery
              section={section}
              story={story}
              stretch={stretch === '1'}
              bare={bare === '1'}
            />
          );
        }
        return { default: Page };
      });

interface GallerySearch {
  section: string;
  story?: string;
  stretch?: string;
  bare?: string;
}

/** The router turns "1" into a number, so every value is turned back into text. */
function asText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function readSearch(search: Record<string, unknown>): GallerySearch {
  const [story, stretch, bare] = [search.story, search.stretch, search.bare].map(asText);
  return {
    section: asText(search.section) ?? 'all',
    ...(story !== undefined && { story }),
    ...(stretch !== undefined && { stretch }),
    ...(bare !== undefined && { bare }),
  };
}

export const Route = createFileRoute('/components-gallery')({
  validateSearch: readSearch,
  beforeLoad: () => {
    // TanStack Router's documented way to answer "not found": notFound() returns a special object.
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    if (import.meta.env.MODE === 'production') throw notFound();
  },
  component: Gallery,
});

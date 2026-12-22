import { createRouter, type RouterHistory } from '@tanstack/react-router';

import { routeTree } from '@/routeTree.gen.ts';

import { RouteErrorPage } from './RouteErrorPage.tsx';

/** `history` is only given by tests (an in-memory history). */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    // Each page catches its own failure, so the app shell around it stays.
    defaultErrorComponent: RouteErrorPage,
    ...(history && { history }),
  });
}

export const router = createAppRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

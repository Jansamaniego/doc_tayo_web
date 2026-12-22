import type { ReactNode } from 'react';

/** The main area of a page shown without the app shell: a message in the middle of the screen. */
export function StandaloneMain({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-12 outline-none"
    >
      {children}
    </main>
  );
}

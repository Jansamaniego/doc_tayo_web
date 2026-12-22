import { createContext } from 'react';

/**
 * True inside the app shell's main area. A page that can also stand alone (not found, an error) then
 * leaves out its own `<main>` and its own frame. It lives here, not with the shell, so those pages can
 * read it at startup without loading the shell.
 */
export const InShell = createContext(false);

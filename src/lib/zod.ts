import { z } from 'zod/mini';

// zod/mini: the same validation as zod with a function-style API (`z.optional(z.string())`), so only
// what is used is bundled. Its classic build cost 22 kB gzip at startup (plan.md §11).
// Zod's JIT compiles validators with `new Function`, which the Content-Security-Policy forbids
// (a `script-src` violation even when the probe is caught). Always import `z` from here.
z.config({ jitless: true });

export { z };

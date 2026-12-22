import { z } from 'zod'

// Zod's JIT probes `new Function` on every schema; the site CSP has no 'unsafe-eval', so each probe is a violation report
// (console issue + a Sentry message through /api/csp-report). Must be the first import of `main.ts`: Zod reads `jitless` when a
// schema is constructed (module evaluation of `@carplates/shared`), which runs before the body of `main.ts`.
z.config({ jitless: true })

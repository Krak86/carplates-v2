// Vendors GraphiQL (docs/stack-expansion-plan.md Phase 2 step 11) into same-origin static files: apps/admin-ng/public/graphiql/
// (git-ignored; `ng build` copies public/ into the admin build). Run before `ng build` / `ng serve` (see the package.json scripts).
// Same origin on purpose: no third-party script on the origin that holds the admin session, and the Monaco web workers load from
// 'self', so the site CSP (no worker-src, no blob:) needs no exception.
import { build } from 'esbuild'
import { cp, mkdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const here = new URL('./', import.meta.url)
const out = new URL('../public/graphiql/', import.meta.url)
const path = (rel, base = here) => fileURLToPath(new URL(rel, base))

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })

await build({
  entryPoints: {
    main: path('main.tsx'),
    'editor.worker': path('workers/editor.worker.ts'),
    'json.worker': path('workers/json.worker.ts'),
    'graphql.worker': path('workers/graphql.worker.ts')
  },
  outdir: fileURLToPath(out),
  bundle: true,
  // iife = classic scripts and classic workers: no module worker support needed, nothing to eval.
  format: 'iife',
  target: 'es2022',
  platform: 'browser',
  minify: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.graphql': 'text', '.ttf': 'file' },
  assetNames: '[name]-[hash]',
  legalComments: 'none',
  logLevel: 'info'
})

await cp(new URL('index.html', here), new URL('index.html', out))

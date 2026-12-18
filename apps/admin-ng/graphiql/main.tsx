import 'graphiql/style.css'

import { createGraphiQLFetcher } from '@graphiql/toolkit'
import { GraphiQL } from 'graphiql'
import { buildSchema } from 'graphql'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'

// The committed contract, embedded at build time: prod introspection stays off, so GraphiQL gets the schema from here.
import sdl from '../../../packages/graphql/schema.graphql'

// Zod's JIT probes `new Function`; the site CSP has no 'unsafe-eval' (same reason as src/app/core/zod-config.ts).
z.config({ jitless: true })

const API_GRAPHQL = '/api/graphql'
const SESSION_URL = '/api/auth/me'
// Where a non-admin goes: the public site (same constant as src/app/core/urls.ts, a separate bundle).
const SIGN_IN_URL = '/'

// Monaco web workers: classic workers from the same origin (built next to this file by build.mjs).
const WORKERS: Record<string, string> = { json: 'json.worker.js', graphql: 'graphql.worker.js' }
globalThis.MonacoEnvironment = {
  getWorker: (_workerId, label) => new Worker(WORKERS[label] ?? 'editor.worker.js')
}

const sessionSchema = z.object({ user: z.object({ role: z.string() }).nullable() })

// toolkit 1.1 has no `credentials` option: pass our own fetch (the session cookie; same origin). Incremental delivery (@defer) is off so this
// fetch is the one used.
const fetcher = createGraphiQLFetcher({
  url: API_GRAPHQL,
  enableIncrementalDelivery: false,
  fetch: (input, init) => fetch(input, { ...init, credentials: 'include' })
})

const root = createRoot(document.getElementById('root')!)

async function isAdmin(): Promise<boolean> {
  const res = await fetch(SESSION_URL, { credentials: 'include' })
  if (!res.ok) return false
  return sessionSchema.parse(await res.json()).user?.role === 'admin'
}

// Same admin check as the Angular shell. The API still answers FORBIDDEN on admin fields, this only keeps the page itself closed.
isAdmin()
  .then(admin => {
    if (!admin) {
      root.render(
        <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
          <p>This area is for administrators.</p>
          <a href={SIGN_IN_URL} target="_top">
            Sign in on carsua.app
          </a>
        </div>
      )
      return
    }
    root.render(
      <GraphiQL fetcher={fetcher} schema={buildSchema(sdl)} defaultQuery={'{\n  makes {\n    name\n  }\n}\n'} />
    )
  })
  .catch((err: unknown) => {
    console.error(err)
    root.render(<p role="alert">Could not reach the API. Reload to retry.</p>)
  })

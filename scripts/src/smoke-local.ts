/**
 * "No keys, no crash" check for a local stack (docs/local-setup.md). Calls every GET operation of the API's own OpenAPI document with
 * sample values, then pings the other local services. Pass = any answer below 500, or a typed JSON 503 ("not configured").
 * Fail = any other 5xx, a timeout or a connection error. Nothing is written; only GETs are sent.
 *
 *   pnpm smoke:local                         # API on http://localhost:3000 (start it first: pnpm dev)
 *   pnpm smoke:local --api http://localhost:3000 --timeout 30 --concurrency 4
 *
 * The API's per-IP throttle can answer 429 to a burst: start it with THROTTLE_DISABLED=true for a complete run (429 counts as a pass).
 */
import { assertKnownFlags, listFlag } from './local/flags.js'
import { buildUrl, getOperations, judge } from './local/smoke-lib.js'

const argv = process.argv.slice(2)
assertKnownFlags(argv, ['--api', '--timeout', '--concurrency'])
const api = (listFlag(argv, '--api')[0] ?? 'http://localhost:3000').replace(/\/+$/, '')
const timeoutMs = Number(listFlag(argv, '--timeout')[0] ?? 30) * 1000
const concurrency = Number(listFlag(argv, '--concurrency')[0] ?? 4)

type Outcome = { label: string; status: 'pass' | 'fail' | 'skip' | 'down'; note: string; ms: number }

async function probe(label: string, url: string): Promise<Outcome> {
  const t0 = Date.now()
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json, text/html;q=0.8' }
    })
    await res.arrayBuffer()
    const verdict = judge(res.status, res.headers.get('content-type'))
    return verdict.ok
      ? { label, status: 'pass', note: verdict.note ?? String(res.status), ms: Date.now() - t0 }
      : { label, status: 'fail', note: verdict.reason, ms: Date.now() - t0 }
  } catch (e) {
    const cause = (e as { cause?: { code?: string } }).cause?.code
    const refused = cause === 'ECONNREFUSED'
    return {
      label,
      status: refused ? 'down' : 'fail',
      note: refused ? 'not running' : e instanceof Error ? e.message : String(e),
      ms: Date.now() - t0
    }
  }
}

/** Runs `tasks` with at most `limit` in flight, keeping the result order. */
async function pool<T>(tasks: readonly (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = new Array<T>(tasks.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++
        out[i] = await (tasks[i] as () => Promise<T>)()
      }
    })
  )
  return out
}

async function main(): Promise<void> {
  let doc: unknown
  try {
    const res = await fetch(`${api}/api/docs-json`, { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) throw new Error(`HTTP ${String(res.status)}`)
    doc = await res.json()
  } catch (e) {
    console.error(
      `✗ The API is not reachable at ${api} (${e instanceof Error ? e.message : String(e)}). Start it with \`pnpm dev\` (Swagger must be on, as it is outside production).`
    )
    process.exitCode = 1
    return
  }

  const outcomes: Outcome[] = []
  const tasks: (() => Promise<Outcome>)[] = []
  for (const op of getOperations(doc)) {
    const built = buildUrl(api, op)
    if ('skipped' in built) outcomes.push({ label: `GET ${op.path}`, status: 'skip', note: built.skipped, ms: 0 })
    else tasks.push(() => probe(`GET ${op.path}`, built.url))
  }
  outcomes.push(...(await pool(tasks, concurrency)))

  const services: [string, string][] = [
    ['web (Vite)', 'http://localhost:5173/'],
    ['admin (Angular)', 'http://localhost:4200/'],
    ['landing (Astro)', 'http://localhost:4321/'],
    ['cms (Strapi)', 'http://localhost:1337/_health'],
    ['alpr', 'http://localhost:8088/healthz'],
    ['mailpit', 'http://localhost:8025/']
  ]
  outcomes.push(...(await Promise.all(services.map(([label, url]) => probe(label, url)))))

  const count = (s: Outcome['status']): number => outcomes.filter(o => o.status === s).length
  for (const o of outcomes.filter(x => x.status === 'fail')) console.log(`✗ ${o.label}: ${o.note} (${String(o.ms)} ms)`)
  for (const o of outcomes.filter(x => x.status === 'skip')) console.log(`- ${o.label}: skipped, ${o.note}`)
  for (const o of outcomes.filter(x => x.status === 'down')) console.log(`- ${o.label}: not running`)
  const typed503 = outcomes.filter(o => o.status === 'pass' && o.note.startsWith('typed 503'))
  const throttled = outcomes.filter(o => o.status === 'pass' && o.note.startsWith('throttled'))
  for (const o of typed503) console.log(`~ ${o.label}: typed 503 (not configured here)`)
  if (throttled.length)
    console.log(
      `~ ${String(throttled.length)} answers were 429 (throttled): start the API with THROTTLE_DISABLED=true and run again`
    )
  const slow = outcomes.filter(o => o.status === 'pass' && o.ms > 5000)
  for (const o of slow) console.log(`⚠ ${o.label}: slow (${String(o.ms)} ms)`)
  console.log(
    `\n${String(count('pass'))} passed, ${String(count('fail'))} failed, ${String(count('skip'))} skipped, ${String(count('down'))} services not running`
  )
  if (count('fail')) process.exitCode = 1
}

await main()

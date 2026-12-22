import { z } from 'zod'

/** Pure parts of `pnpm smoke:local`: reading the API's OpenAPI document, filling path / required query params, judging an answer. */

const ParamSchema = z.object({ name: z.string(), in: z.string(), required: z.boolean().optional() })
const DocSchema = z.object({
  paths: z.record(
    z.string(),
    z.object({ get: z.object({ parameters: z.array(ParamSchema).optional() }).optional() }).loose()
  )
})

export type Param = { name: string; in: string; required: boolean }
export type Operation = { path: string; params: Param[] }

/** Every GET operation of the document (the smoke check never sends anything that changes data). */
export function getOperations(doc: unknown): Operation[] {
  const parsed = DocSchema.parse(doc)
  return Object.entries(parsed.paths).flatMap(([path, item]) =>
    item.get
      ? [
          {
            path,
            params: (item.get.parameters ?? []).map(p => ({ name: p.name, in: p.in, required: p.required ?? false }))
          }
        ]
      : []
  )
}

/** Plausible values by parameter name. A miss is a 404 / 400 / empty answer, which passes; only a 5xx is a bug. */
export const SAMPLE_VALUES: Readonly<Record<string, string>> = {
  plate: 'ВЕ7116АА',
  vin: '1HGCM82633A004352',
  make: 'toyota',
  brand: 'toyota',
  model: 'camry',
  year: '2020',
  q: 'toyota',
  symbol: 'AAPL',
  lang: 'en',
  dimension: 'fuel',
  slug: 'toyota',
  id: '1',
  token: 'smoke',
  file: 'smoke.png'
}

export type Built = { url: string } | { skipped: string }

/** Fills the path params and the required query params; an operation it cannot fill is skipped (and listed), not failed. */
export function buildUrl(base: string, op: Operation): Built {
  let path = op.path
  const query = new URLSearchParams()
  for (const p of op.params) {
    if (p.in !== 'path' && !(p.in === 'query' && p.required)) continue
    const value = SAMPLE_VALUES[p.name]
    if (value === undefined) return { skipped: `no sample value for ${p.in} param "${p.name}"` }
    if (p.in === 'path') path = path.replace(`{${p.name}}`, encodeURIComponent(value))
    else query.set(p.name, value)
  }
  const qs = query.toString()
  return { url: `${base.replace(/\/+$/, '')}${path}${qs ? `?${qs}` : ''}` }
}

export type Verdict = { ok: true; note?: string } | { ok: false; reason: string }

/**
 * A feature without its key or upstream must answer a typed 503 (a JSON body) or an empty result, never another 5xx.
 * 4xx is fine (no such plate, bad sample value, sign-in needed, throttled).
 */
export function judge(status: number, contentType: string | null): Verdict {
  if (status < 500)
    return status === 429
      ? { ok: true, note: 'throttled (start the API with THROTTLE_DISABLED=true for a complete run)' }
      : { ok: true }
  if (status === 503 && (contentType ?? '').includes('json'))
    return { ok: true, note: 'typed 503 (feature not configured)' }
  return { ok: false, reason: `HTTP ${String(status)}${contentType ? ` (${contentType})` : ''}` }
}

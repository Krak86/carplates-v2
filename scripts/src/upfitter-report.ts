/**
 * Coverage of the upfitter base-model table (`UPFITTER_MODELS` in @carplates/shared): for each upfitter (СКС, АП), the raw
 * registry model codes of its passenger cars by count, mapped to a base car or not, and the mapped share. Read-only.
 *
 *   pnpm report:upfitters                 # top 40 unmapped codes per upfitter
 *   pnpm report:upfitters --top 100
 *   pnpm report:upfitters --all           # every kind of vehicle, not only passenger cars
 *
 * Extend the table from the top unmapped codes, but only with rows backed by cc / weights / VIN / press evidence.
 */
import { createDb } from '@carplates/db'
import { UPFITTERS, upfitterBase } from '@carplates/shared'
import { sql } from 'drizzle-orm'

type Row = { brand: string; model: string | null; n: number }

const PASSENGER_KIND = 'ЛЕГКОВИЙ'
const topIndex = process.argv.indexOf('--top')
const TOP = Number(process.argv[topIndex + 1]) > 0 && topIndex > 0 ? Number(process.argv[topIndex + 1]) : 40
const ALL_KINDS = process.argv.includes('--all')

const pct = (part: number, total: number): string => (total ? `${((part / total) * 100).toFixed(1)}%` : '-')

/** The model code head for display: text before the first dash, underscore or space. */
const codeHead = (model: string | null): string => (model ?? '').trim().split(/[-_\s]/)[0] || '(none)'

async function main(): Promise<void> {
  const { db, close } = createDb()
  try {
    const kindFilter = ALL_KINDS ? sql`` : sql`AND kind = ${PASSENGER_KIND}`
    for (const u of UPFITTERS) {
      const pattern = `^(${u.brandTokens.join('|')})(\\s|$)`
      const { rows } = await db.execute<Row>(sql`
        SELECT brand, model, count(*)::int AS n
        FROM registry.current_registration
        WHERE brand ~* ${pattern} ${kindFilter}
        GROUP BY brand, model`)
      const codes = new Map<string, { n: number; mapped: boolean; base: string; pairs: number }>()
      let total = 0
      let mapped = 0
      for (const r of rows) {
        const hit = upfitterBase(r.brand, r.model)
        // The code may sit in the brand text when the model is empty: show it from there.
        const head =
          codeHead(r.model) === '(none)' ? codeHead(r.brand.split(/\s+/).slice(1).join(' ')) : codeHead(r.model)
        const key = hit?.code ?? head.toUpperCase()
        const cur = codes.get(key) ?? {
          n: 0,
          mapped: Boolean(hit),
          base: hit ? `${hit.base.brand} ${hit.base.model}` : '',
          pairs: 0
        }
        cur.n += r.n
        cur.pairs++
        codes.set(key, cur)
        total += r.n
        if (hit) mapped += r.n
      }
      const sorted = [...codes].sort((a, b) => b[1].n - a[1].n)
      console.log(
        `\n== ${u.id} (${u.brandTokens.join('/')}, WMI ${u.vinWmi}) ${ALL_KINDS ? 'all kinds' : 'passenger cars'} ==`
      )
      console.log(`${total} cars, ${rows.length} raw pairs, mapped ${mapped} (${pct(mapped, total)})`)
      console.log('\nmapped codes:')
      for (const [code, c] of sorted.filter(([, c]) => c.mapped))
        console.log(`  ${code.padEnd(10)} ${String(c.n).padStart(6)}  ${c.base}`)
      console.log(`\ntop ${TOP} unmapped codes:`)
      for (const [code, c] of sorted.filter(([, c]) => !c.mapped).slice(0, TOP)) {
        console.log(
          `  ${code.padEnd(10)} ${String(c.n).padStart(6)}  ${pct(c.n, total).padStart(6)}  (${c.pairs} raw pair(s))`
        )
      }
    }
  } finally {
    await close()
  }
}

await main()

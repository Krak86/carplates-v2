import { count, sql } from 'drizzle-orm'

import { createDb, ingestedResources, registrations } from '@carplates/db'

/**
 * What `registry.registrations` holds, so a setup never erases real data (CLAUDE.md: thousands = synthetic, millions = real).
 * `synthetic` needs BOTH a small table and no `ingested_resources` row: the demo seed writes none, every real load writes one.
 */
export type RegistryState = 'empty' | 'synthetic' | 'real'

export const SYNTHETIC_MAX_ROWS = 5000

export function classifyRegistry(rows: number, ingestedResourceRows: number): RegistryState {
  if (rows === 0) return 'empty'
  return rows <= SYNTHETIC_MAX_ROWS && ingestedResourceRows === 0 ? 'synthetic' : 'real'
}

export type RegistryCounts = { rows: number; ingestedResources: number; state: RegistryState }

/** Counts first (`count(*)`, as the rule demands); callers decide what to do with the answer. */
export async function readRegistry(): Promise<RegistryCounts> {
  const { db, close } = createDb()
  try {
    const [r] = await db.select({ n: count() }).from(registrations)
    const [i] = await db.select({ n: count() }).from(ingestedResources)
    const rows = Number(r?.n ?? 0)
    const resources = Number(i?.n ?? 0)
    return { rows, ingestedResources: resources, state: classifyRegistry(rows, resources) }
  } finally {
    await close()
  }
}

/**
 * Empties `registry.registrations` for the real-data setup, but ONLY when it is the demo seed: the counts are read again here, in the same
 * call, so a table that gained real rows since the caller looked is never touched. Returns the rows removed (0 = nothing done).
 */
export async function clearSyntheticRegistry(): Promise<number> {
  const { db, close } = createDb()
  try {
    const [r] = await db.select({ n: count() }).from(registrations)
    const [i] = await db.select({ n: count() }).from(ingestedResources)
    const rows = Number(r?.n ?? 0)
    if (classifyRegistry(rows, Number(i?.n ?? 0)) !== 'synthetic') return 0
    await db.execute(sql`TRUNCATE registry.registrations RESTART IDENTITY`)
    return rows
  } finally {
    await close()
  }
}

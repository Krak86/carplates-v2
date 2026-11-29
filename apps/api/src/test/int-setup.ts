/**
 * Vitest globalSetup for the Postgres integration project (`pnpm test:int`).
 * Targets a dedicated DB (`carplates_test`), never the dev/real one:
 *   1. guard: abort unless the DB name is `carplates_test` and, if the table exists, it holds < 100k rows,
 *   2. create the DB when missing (via the `postgres` maintenance DB),
 *   3. apply migrations (idempotent),
 *   4. load the synthetic seed (`pnpm db:seed`, which TRUNCATEs registrations: hence the guard first).
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { Pool } from 'pg'

import { runMigrations } from '@carplates/db'

export const TEST_DB_NAME = 'carplates_test'
export const REAL_DATA_ROW_LIMIT = 100_000
const DEFAULT_TEST_URL = `postgres://carplates:carplates@localhost:5432/${TEST_DB_NAME}`

function withDatabase(url: string, name: string): string {
  const u = new URL(url)
  u.pathname = `/${name}`
  return u.toString()
}

export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_URL
}

/** Throws unless `url` is safe to TRUNCATE. Exported for the guard's own test. */
export async function assertSafeTestDatabase(url: string): Promise<void> {
  const name = decodeURIComponent(new URL(url).pathname.slice(1))
  if (name !== TEST_DB_NAME)
    throw new Error(`integration tests refuse database "${name}": the name must be "${TEST_DB_NAME}"`)

  const pool = new Pool({ connectionString: url })
  try {
    const { rows } = await pool.query<{ exists: boolean }>(
      `SELECT to_regclass('registry.registrations') IS NOT NULL AS exists`
    )
    if (!rows[0]?.exists) return
    const { rows: counts } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM registry.registrations')
    const n = counts[0]?.n ?? 0
    if (n >= REAL_DATA_ROW_LIMIT)
      throw new Error(
        `integration tests refuse "${name}": ${n} registrations looks like real data (limit ${REAL_DATA_ROW_LIMIT})`
      )
  } finally {
    await pool.end()
  }
}

async function ensureDatabase(url: string): Promise<void> {
  const pool = new Pool({ connectionString: withDatabase(url, 'postgres') })
  try {
    const { rowCount } = await pool.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB_NAME])
    if (!rowCount) await pool.query(`CREATE DATABASE ${TEST_DB_NAME}`)
  } finally {
    await pool.end()
  }
}

export default async function setup(): Promise<void> {
  const url = testDatabaseUrl()
  try {
    await ensureDatabase(url)
  } catch (err) {
    throw new Error(`cannot reach Postgres for integration tests (run \`pnpm db:up\`): ${(err as Error).message}`, {
      cause: err
    })
  }
  await assertSafeTestDatabase(url)
  await runMigrations(url)

  // The seed script reads DATABASE_URL; run it against the test DB only.
  const scriptsDir = fileURLToPath(new URL('../../../../scripts/', import.meta.url))
  const seed = spawnSync(process.execPath, ['--import', 'tsx', 'src/seed.ts'], {
    cwd: scriptsDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit'
  })
  if (seed.status !== 0) throw new Error(`synthetic seed failed (exit ${seed.status})`)

  // Specs (and the api's loadEnv) read DATABASE_URL from the worker env.
  process.env.DATABASE_URL = url
}

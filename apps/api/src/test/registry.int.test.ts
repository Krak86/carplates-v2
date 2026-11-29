import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { refreshCurrentRegistration, refreshStats, registrations, runMigrations } from '@carplates/db'
import type { RegistrationInsert } from '@carplates/db'
import { normalizePlate } from '@carplates/shared'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { PlateModule } from '../plate/plate.module.js'
import { StatsModule } from '../stats/stats.module.js'
import { VinModule } from '../vin/vin.module.js'
import { assertTestDatabaseEnv, createIntApp, openTestDb } from './int-app.js'

const PLATE = normalizePlate('ІІ9999ІІ')
const VIN = 'ZZZVN000000000042'
const SOURCE = 'int-test'

const base: RegistrationInsert = {
  plate: PLATE,
  vin: VIN,
  operCode: 100,
  operName: 'ПЕРША РЕЄСТРАЦІЯ',
  dReg: '2020-01-10',
  brand: 'SKODA',
  model: 'OCTAVIA',
  sourceResourceId: SOURCE
}
/** The 2026 shape: no plate, only the VIN (ck_reg_identity). */
const plateless: RegistrationInsert = {
  ...base,
  plate: null,
  operCode: 300,
  operName: 'ПЕРЕРЕЄСТРАЦІЯ',
  dReg: '2026-07-02'
}

describe('registry over real Postgres', () => {
  let app: NestFastifyApplication
  const conn = openTestDb()

  beforeAll(async () => {
    app = await createIntApp([PlateModule, VinModule, StatsModule])
    await conn.db.delete(registrations).where(eq(registrations.sourceResourceId, SOURCE))
  })
  afterAll(async () => {
    await conn.db.delete(registrations).where(eq(registrations.sourceResourceId, SOURCE))
    await refreshCurrentRegistration(conn.db)
    await refreshStats(conn.db)
    await app.close()
    await conn.close()
  })

  it('migrations apply idempotently', async () => {
    expect(await runMigrations(assertTestDatabaseEnv())).toEqual([])
  })

  it('ingest INSERT ... ON CONFLICT DO NOTHING is a no-op the second time, for plated and plateless rows', async () => {
    const insert = (rows: RegistrationInsert[]) =>
      conn.db.insert(registrations).values(rows).onConflictDoNothing().returning({ id: registrations.id })

    expect(await insert([base, plateless])).toHaveLength(2)
    expect(await insert([base, plateless])).toHaveLength(0)

    const [{ n }] = (
      await conn.db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM registry.registrations WHERE source_resource_id = ${SOURCE}`
      )
    ).rows as [{ n: number }]
    expect(n).toBe(2)
  })

  it('a plateless row is reachable from the plate search through its VIN', async () => {
    await refreshCurrentRegistration(conn.db)
    const res = await app.inject({ method: 'GET', url: `/api/plate/${encodeURIComponent(PLATE)}/history` })
    expect(res.statusCode).toBe(200)
    const dates = res.json().actions.map((a: { dReg: string }) => a.dReg)
    expect(dates).toEqual(['2026-07-02', '2020-01-10'])
  })

  it('a plateless row is keyed on its VIN in the VIN search', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/vin/${VIN}` })
    expect(res.statusCode).toBe(200)
    const registry = res.json().registry
    expect(registry.actions).toHaveLength(2)
    expect(registry.actions[0].plate).toBeNull()
  })

  it('refreshStats rolls the new rows into stats_summary', async () => {
    const count = async (): Promise<{ total: number; plateless: number }> => {
      const res = await app.inject({ method: 'GET', url: '/api/stats' })
      expect(res.statusCode).toBe(200)
      const s = res.json().summary
      return { total: s.totalRows, plateless: s.plateless }
    }
    await refreshStats(conn.db)
    const withRows = await count()

    await conn.db.delete(registrations).where(inArray(registrations.vin, [VIN]))
    await refreshStats(conn.db)
    const without = await count()

    expect(withRows.total - without.total).toBe(2)
    expect(withRows.plateless - without.plateless).toBe(1)
  })
})

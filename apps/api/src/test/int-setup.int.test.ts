import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'

import { assertSafeTestDatabase, TEST_DB_NAME, testDatabaseUrl } from './int-setup.js'

describe('integration plumbing', () => {
  it('runs against the dedicated test DB, migrated and seeded', async () => {
    const url = testDatabaseUrl()
    expect(new URL(url).pathname).toBe(`/${TEST_DB_NAME}`)
    const pool = new Pool({ connectionString: url })
    try {
      const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM registry.registrations')
      expect(rows[0]?.n).toBeGreaterThan(0)
    } finally {
      await pool.end()
    }
  })

  it('guard refuses any other database name', async () => {
    await expect(assertSafeTestDatabase('postgres://carplates:carplates@localhost:5432/carplates')).rejects.toThrow(
      /must be "carplates_test"/
    )
  })
})

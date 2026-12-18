import { jobRequests } from '@carplates/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { openTestDb } from '../test/int-app.js'
import { insertJobRequest, listJobRequests } from './job-requests.js'

describe('job requests over real Postgres', () => {
  const conn = openTestDb()
  const clear = () => conn.db.delete(jobRequests).where(eq(jobRequests.job, 'derived-refresh'))

  beforeEach(clear)
  afterAll(async () => {
    await clear()
    await conn.close()
  })

  it('queues a request and lists it newest first', async () => {
    const row = await insertJobRequest(conn.db, 'derived-refresh', 'admin@example.com')
    expect(row).toMatchObject({ job: 'derived-refresh', requestedBy: 'admin@example.com', status: 'queued' })
    expect((await listJobRequests(conn.db, 5))[0]?.id).toBe(row?.id)
  })

  it('collapses a double click: a second request while one is queued or running returns null', async () => {
    expect(await insertJobRequest(conn.db, 'derived-refresh', 'a')).not.toBeNull()
    expect(await insertJobRequest(conn.db, 'derived-refresh', 'a')).toBeNull()
    await conn.db.update(jobRequests).set({ status: 'running' }).where(eq(jobRequests.job, 'derived-refresh'))
    expect(await insertJobRequest(conn.db, 'derived-refresh', 'a')).toBeNull()
  })

  it('accepts a new request once the previous one is done or failed', async () => {
    await insertJobRequest(conn.db, 'derived-refresh', 'a')
    await conn.db.update(jobRequests).set({ status: 'failed' }).where(eq(jobRequests.job, 'derived-refresh'))
    expect(await insertJobRequest(conn.db, 'derived-refresh', 'a')).not.toBeNull()
  })

  it('refuses a status outside the allowed set', async () => {
    await expect(
      conn.db.insert(jobRequests).values({ job: 'derived-refresh', requestedBy: 'a', status: 'nope' })
    ).rejects.toThrow()
  })
})

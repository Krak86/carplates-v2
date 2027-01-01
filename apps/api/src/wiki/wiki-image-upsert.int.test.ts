import { findWikiImage, upsertWikiImages, wikiImage } from '@carplates/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { openTestDb } from '@/test/int-app.js'

const BRAND = 'zz-upsert-test'
const key = { brand: BRAND, model: 'probe', year: 0 }
const ok = (name: string) => ({ ...key, status: 'ok', imageUrl: `https://upload.wikimedia.org/${name}` })
const notFound = { ...key, status: 'not_found', imageUrl: null }

describe('upsertWikiImages keepOk (seed CSV into a filled table) over real Postgres', () => {
  const conn = openTestDb()
  const stored = () => findWikiImage(conn.db, key)

  beforeEach(async () => {
    await conn.db.delete(wikiImage).where(eq(wikiImage.brand, BRAND))
  })
  afterAll(async () => {
    await conn.db.delete(wikiImage).where(eq(wikiImage.brand, BRAND))
    await conn.close()
  })

  it('keeps a stored photo against a not_found row', async () => {
    await upsertWikiImages(conn.db, [ok('live.jpg')])
    await upsertWikiImages(conn.db, [notFound], { refresh: true, keepOk: true })
    expect((await stored())?.status).toBe('ok')
  })

  it('fills a not_found row with a photo, and replaces a photo with a photo', async () => {
    await upsertWikiImages(conn.db, [notFound])
    await upsertWikiImages(conn.db, [ok('first.jpg')], { refresh: true, keepOk: true })
    expect((await stored())?.status).toBe('ok')

    await upsertWikiImages(conn.db, [ok('second.jpg')], { refresh: true, keepOk: true })
    expect((await stored())?.imageUrl).toContain('second.jpg')
  })
})

import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  findWikiCandidates,
  listPendingWikiCandidates,
  reviewWikiCandidate,
  wikiImageCandidate,
  wikiImageCandidateReview
} from '@carplates/db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthModule } from '@/auth/auth.module.js'
import { CatalogModule } from '@/catalog/catalog.module.js'
import { MailModule } from '@/mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '@/shares/shares.module.js'
import { createIntApp, openTestDb } from '@/test/int-app.js'
import { GraphqlModule } from './graphql.module.js'

// `loadEnv` caches on first call, so both flags are set before any import runs.
const TOKEN = 'wiki-review-int-test-service-token-0123456789'
const previous = vi.hoisted(() => {
  const old = { graphql: process.env.GRAPHQL_ENABLED, token: process.env.CONSOLE_SERVICE_TOKEN }
  process.env.GRAPHQL_ENABLED = 'true'
  process.env.CONSOLE_SERVICE_TOKEN = 'wiki-review-int-test-service-token-0123456789'
  return old
})

const BRAND = 'zz-review-test'
const MODEL = 'probe'
const GOOD = 'File:Probe good.jpg'
const BAD = 'File:Probe bad.jpg'
const SKIPPED = 'File:Probe skipped.jpg'

function candidate(title: string, status: 'ok' | 'skip', quality: number) {
  return {
    brand: BRAND,
    model: MODEL,
    title,
    imageUrl: `https://upload.wikimedia.org/${encodeURIComponent(title)}`,
    imageWidth: 1600,
    imageHeight: 900,
    status,
    quality,
    algo: 1
  }
}

describe('wiki candidate review over real Postgres', () => {
  const conn = openTestDb()
  let app: NestFastifyApplication

  const clear = async () => {
    await conn.db.delete(wikiImageCandidateReview).where(eq(wikiImageCandidateReview.brand, BRAND))
    await conn.db.delete(wikiImageCandidate).where(eq(wikiImageCandidate.brand, BRAND))
  }
  const seed = () =>
    conn.db
      .insert(wikiImageCandidate)
      .values([candidate(GOOD, 'ok', 2), candidate(BAD, 'ok', 1), candidate(SKIPPED, 'skip', 0)])
  const titles = (rows: { title: string }[]) => rows.map(r => r.title)
  const reviewRows = () =>
    conn.db.select().from(wikiImageCandidateReview).where(eq(wikiImageCandidateReview.brand, BRAND))

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule, CatalogModule, GraphqlModule])
  })
  beforeEach(async () => {
    await clear()
    await seed()
  })
  afterAll(async () => {
    await clear()
    await app.close()
    await conn.close()
    if (previous.graphql === undefined) delete process.env.GRAPHQL_ENABLED
    else process.env.GRAPHQL_ENABLED = previous.graphql
    if (previous.token === undefined) delete process.env.CONSOLE_SERVICE_TOKEN
    else process.env.CONSOLE_SERVICE_TOKEN = previous.token
  })

  describe('queries', () => {
    it('queues only ok candidates with no review row, best quality first', async () => {
      const page = await listPendingWikiCandidates(conn.db, 100)
      const ours = page.candidates.filter(c => c.brand === BRAND)
      expect(titles(ours)).toEqual([GOOD, BAD])
      expect(page.pending).toBeGreaterThanOrEqual(2)
      await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: GOOD }, 'approved', 'a@example.com')
      const after = await listPendingWikiCandidates(conn.db, 100)
      expect(titles(after.candidates.filter(c => c.brand === BRAND))).toEqual([BAD])
      expect(after.pending).toBe(page.pending - 1)
    })

    it('hides a rejected photo from the site lookup, keeps pending and approved ones', async () => {
      await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: BAD }, 'rejected', 'a@example.com')
      await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: GOOD }, 'approved', 'a@example.com')
      expect(titles(await findWikiCandidates(conn.db, BRAND, MODEL))).toEqual([GOOD])
    })

    it('keeps a decision across a rescan (the scan deletes and re-inserts the model rows)', async () => {
      await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: BAD }, 'rejected', 'a@example.com')
      await conn.db.delete(wikiImageCandidate).where(eq(wikiImageCandidate.brand, BRAND))
      await seed()
      expect(titles(await findWikiCandidates(conn.db, BRAND, MODEL))).toEqual([GOOD])
    })
  })

  describe('reviewWikiCandidate', () => {
    it('changes a decision in place and records who made it', async () => {
      const key = { brand: BRAND, model: MODEL, title: GOOD }
      await reviewWikiCandidate(conn.db, key, 'rejected', 'a@example.com')
      const row = await reviewWikiCandidate(conn.db, key, 'approved', 'b@example.com')
      expect(row).toEqual({ ...key, decision: 'approved', reviewedBy: 'b@example.com' })
      expect(await reviewRows()).toHaveLength(1)
    })

    it('stores nothing for an unknown key or a skipped candidate', async () => {
      expect(
        await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: 'File:Nope.jpg' }, 'rejected', 'a')
      ).toBeNull()
      expect(
        await reviewWikiCandidate(conn.db, { brand: BRAND, model: MODEL, title: SKIPPED }, 'rejected', 'a')
      ).toBeNull()
      expect(await reviewRows()).toEqual([])
    })

    it('refuses a decision outside the allowed set at the table', async () => {
      await expect(
        conn.db
          .insert(wikiImageCandidateReview)
          .values({ brand: BRAND, model: MODEL, title: GOOD, decision: 'maybe', reviewedBy: 'a' })
      ).rejects.toThrow()
    })
  })

  describe('POST /api/graphql admin gate', () => {
    const queue = '{ wikiCandidateQueue(limit: 100) { pending candidates { brand title } } }'
    const mutation = (title = GOOD) =>
      `mutation { reviewWikiCandidate(brand: "${BRAND}", model: "${MODEL}", title: "${title}", decision: REJECTED) { decision reviewedBy } }`
    const post = (query: string, headers: Record<string, string> = {}) =>
      app.inject({ method: 'POST', url: '/api/graphql', payload: { query }, headers })

    it('refuses the queue and the mutation with no token', async () => {
      expect((await post(queue)).body).toContain('FORBIDDEN')
      expect((await post(mutation())).body).toContain('FORBIDDEN')
      expect(await reviewRows()).toEqual([])
    })

    it('refuses a wrong token, and ignores x-acting-email without a valid token', async () => {
      const headers = { 'x-service-token': 'x'.repeat(TOKEN.length), 'x-acting-email': 'owner@example.com' }
      expect((await post(mutation(), headers)).body).toContain('FORBIDDEN')
      expect((await post(mutation(), { 'x-acting-email': 'owner@example.com' })).body).toContain('FORBIDDEN')
      expect(await reviewRows()).toEqual([])
    })

    it('lets the console through and audits the acting admin, else the service token', async () => {
      const ok = { 'x-service-token': TOKEN }
      const list = await post(queue, ok)
      expect(list.json<{ errors?: unknown }>().errors).toBeUndefined()
      expect(list.body).toContain(GOOD)

      const first = await post(mutation(GOOD), { ...ok, 'x-acting-email': 'owner@example.com' })
      expect(first.json<{ data: { reviewWikiCandidate: unknown } }>().data.reviewWikiCandidate).toEqual({
        decision: 'REJECTED',
        reviewedBy: 'owner@example.com'
      })
      await post(mutation(BAD), { ...ok, 'x-acting-email': 'not an email' })
      const stored = Object.fromEntries((await reviewRows()).map(r => [r.title, r.reviewedBy]))
      expect(stored).toEqual({ [GOOD]: 'owner@example.com', [BAD]: 'service-token' })
    })

    it('answers NOT_FOUND for a key that is not a candidate', async () => {
      const res = await post(mutation('File:Nope.jpg'), { 'x-service-token': TOKEN })
      expect(res.body).toContain('NOT_FOUND')
    })
  })
})

import { and, asc, count, desc, eq, notExists, sql } from 'drizzle-orm'

import type { Db } from './client.js'
import { wikiImageCandidate as cand, wikiImageCandidateReview as review } from './schema.js'

export type WikiCandidateInfo = {
  title: string
  imageUrl: string
  imageWidth: number
  imageHeight: number
  photoYear: number | null
  attrAuthor: string | null
  attrLicense: string | null
  attrLicenseUrl: string | null
  bucket: string | null
  lab: [number, number, number] | null
  quality: number
}

/** What an admin can decide about a candidate photo (no review row = pending). `rejected` hides it; `approved` is only a marker. */
export const WIKI_REVIEW_DECISIONS = ['approved', 'rejected'] as const
export type WikiReviewDecision = (typeof WIKI_REVIEW_DECISIONS)[number]

/** The review row of the outer `wiki_image_candidate` row, optionally only with this decision (for `notExists`). */
function reviewOf(db: Db, decision?: WikiReviewDecision) {
  return db
    .select({ one: sql`1` })
    .from(review)
    .where(
      and(
        eq(review.brand, cand.brand),
        eq(review.model, cand.model),
        eq(review.title, cand.title),
        decision ? eq(review.decision, decision) : undefined
      )
    )
}

/** The scanned `ok` candidate photos of a model that no admin rejected (`brand` / `model` lower-cased like `wiki_image`), unranked. */
export async function findWikiCandidates(db: Db, brand: string, model: string): Promise<WikiCandidateInfo[]> {
  const rows = await db
    .select()
    .from(cand)
    .where(
      and(eq(cand.brand, brand), eq(cand.model, model), eq(cand.status, 'ok'), notExists(reviewOf(db, 'rejected')))
    )
  return rows.map(r => ({
    title: r.title,
    imageUrl: r.imageUrl,
    imageWidth: r.imageWidth,
    imageHeight: r.imageHeight,
    photoYear: r.photoYear,
    attrAuthor: r.attrAuthor,
    attrLicense: r.attrLicense,
    attrLicenseUrl: r.attrLicenseUrl,
    bucket: r.bucket,
    lab: r.labL != null && r.labA != null && r.labB != null ? [r.labL, r.labA, r.labB] : null,
    quality: r.quality
  }))
}

/** One candidate in the admin review queue: its key (`brand` / `model` lower-cased, `title` = the Commons file title) and the photo facts. */
export type WikiPendingCandidate = {
  brand: string
  model: string
  title: string
  imageUrl: string
  imageWidth: number
  imageHeight: number
  photoYear: number | null
  attrAuthor: string | null
  attrLicense: string | null
  attrLicenseUrl: string | null
  bucket: string | null
  quality: number
}

/** A stored decision. */
export type WikiReview = {
  brand: string
  model: string
  title: string
  decision: WikiReviewDecision
  reviewedBy: string
}

export type WikiPendingPage = { pending: number; candidates: WikiPendingCandidate[] }

/**
 * The review queue: `ok` candidates with no review row (the scan's own `skip` rows are not worth a human look), grouped by model and
 * best quality first, at most `limit`; `pending` is the total still waiting. The anti-join runs on the review table's primary key.
 */
export async function listPendingWikiCandidates(db: Db, limit: number): Promise<WikiPendingPage> {
  const pendingWhere = and(eq(cand.status, 'ok'), notExists(reviewOf(db)))
  const [candidates, [total]] = await Promise.all([
    db
      .select({
        brand: cand.brand,
        model: cand.model,
        title: cand.title,
        imageUrl: cand.imageUrl,
        imageWidth: cand.imageWidth,
        imageHeight: cand.imageHeight,
        photoYear: cand.photoYear,
        attrAuthor: cand.attrAuthor,
        attrLicense: cand.attrLicense,
        attrLicenseUrl: cand.attrLicenseUrl,
        bucket: cand.bucket,
        quality: cand.quality
      })
      .from(cand)
      .where(pendingWhere)
      .orderBy(asc(cand.brand), asc(cand.model), desc(cand.quality), asc(cand.title))
      .limit(limit),
    db.select({ n: count() }).from(cand).where(pendingWhere)
  ])
  return { pending: total?.n ?? 0, candidates }
}

/**
 * Records (or changes) the decision for one candidate. The row is inserted from the candidate itself, so a key that is not an `ok`
 * candidate inserts nothing and returns `null` (an admin cannot plant arbitrary keys). One atomic upsert: a double click or a second
 * admin just overwrites the decision and who made it.
 */
export async function reviewWikiCandidate(
  db: Db,
  key: { brand: string; model: string; title: string },
  decision: WikiReviewDecision,
  reviewedBy: string
): Promise<WikiReview | null> {
  const { rows } = await db.execute<WikiReview>(sql`
    INSERT INTO registry.wiki_image_candidate_review (brand, model, title, decision, reviewed_by)
    SELECT brand, model, title, ${decision}, ${reviewedBy}
    FROM registry.wiki_image_candidate
    WHERE brand = ${key.brand} AND model = ${key.model} AND title = ${key.title} AND status = 'ok'
    ON CONFLICT (brand, model, title)
    DO UPDATE SET decision = EXCLUDED.decision, reviewed_by = EXCLUDED.reviewed_by, reviewed_at = now()
    RETURNING brand, model, title, decision, reviewed_by AS "reviewedBy"`)
  return rows[0] ?? null
}

import { gql } from '@apollo/client'
import { z } from 'zod'

/** The `cacheTag` of the curation queue: the review Server Action calls `updateTag(CURATION_TAG)` so the next render is fresh. */
export const CURATION_TAG = 'curation'

/** How many candidates one page shows (the API caps `wikiCandidateQueue` at 100). */
export const CURATION_LIMIT = 24

/** The decisions an admin can make; the API enum is the upper-case form (`WikiReviewDecision`). */
export const REVIEW_DECISIONS = ['approved', 'rejected'] as const
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number]

export const CURATION_QUERY = gql`
  query ConsoleCurationQueue($limit: Int!) {
    wikiCandidateQueue(limit: $limit) {
      pending
      candidates {
        brand
        model
        title
        imageUrl
        imageWidth
        imageHeight
        photoYear
        attrAuthor
        attrLicense
        attrLicenseUrl
        bucket
        quality
      }
    }
  }
`

export const CURATION_VARIABLES = { limit: CURATION_LIMIT }

export const REVIEW_MUTATION = gql`
  mutation ConsoleReviewWikiCandidate(
    $brand: String!
    $model: String!
    $title: String!
    $decision: WikiReviewDecision!
  ) {
    reviewWikiCandidate(brand: $brand, model: $model, title: $title, decision: $decision) {
      decision
      reviewedBy
    }
  }
`

const candidateSchema = z.object({
  brand: z.string(),
  model: z.string(),
  title: z.string(),
  imageUrl: z.string(),
  imageWidth: z.number(),
  imageHeight: z.number(),
  photoYear: z.number().nullable(),
  attrAuthor: z.string().nullable(),
  attrLicense: z.string().nullable(),
  attrLicenseUrl: z.string().nullable(),
  bucket: z.string().nullable(),
  quality: z.number()
})

/** The queue is admin-only and nullable in the schema: a `null` (token refused) fails the parse and the page shows an error. */
export const curationQueueSchema = z.object({
  wikiCandidateQueue: z.object({ pending: z.number(), candidates: z.array(candidateSchema) })
})

export type CurationQueue = z.infer<typeof curationQueueSchema>['wikiCandidateQueue']
export type CurationCandidate = CurationQueue['candidates'][number]

export const reviewResultSchema = z.object({
  reviewWikiCandidate: z.object({ decision: z.enum(['APPROVED', 'REJECTED']), reviewedBy: z.string() })
})

/** The review form: the candidate key (it names the row, the API checks it exists) and the decision. Nothing else is trusted. */
export const reviewFormSchema = z.object({
  brand: z.string().min(1).max(200),
  model: z.string().min(1).max(200),
  title: z.string().min(1).max(500),
  decision: z.enum(REVIEW_DECISIONS)
})

export type ReviewInput = z.infer<typeof reviewFormSchema>

/** `null` when the form is malformed (fields missing, not text, or an unknown decision). */
export function parseReviewForm(formData: FormData): ReviewInput | null {
  const parsed = reviewFormSchema.safeParse(Object.fromEntries(formData))
  return parsed.success ? parsed.data : null
}

/** The GraphQL variables of a review: the enum is the upper-case decision. */
export function reviewVariables(input: ReviewInput): Record<string, string> {
  return { ...input, decision: input.decision.toUpperCase() }
}

/** The state `useActionState` keeps for one review form. */
export type ReviewState = { error: string | null }

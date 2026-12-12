import { z } from 'zod'

/**
 * Car model guess for a photo without a readable plate (`POST /api/recognize/model`, docs/photo-model-guess-plan.md).
 * Own file on purpose (never `schemas.ts`): new fields are `.nullable().optional()` so saved offline data stays valid.
 * Wording in the UI is always "looks like / possibly": the held-out eval was far below the plan's gate (PLAN.md S3).
 */

/** A guess is shown only from this top score (softmax, calibrated on the eval): below it the eval precision is a coin flip. */
export const PHOTO_MODEL_MIN_SCORE = 0.35
/** Alternatives under the top guess: at least this score, at most this many. */
export const PHOTO_MODEL_ALT_MIN_SCORE = 0.1
export const PHOTO_MODEL_MAX_ALTERNATIVES = 2
/** The API looks at this many cars of one photo (the largest first). */
export const PHOTO_MODEL_MAX_CARS = 3

export const photoModelGuessSchema = z.object({
  /** Catalog slugs: the link is `/cars/:make/:model`. */
  make: z.string(),
  model: z.string(),
  makeName: z.string(),
  modelName: z.string(),
  score: z.number()
})
export type PhotoModelGuess = z.infer<typeof photoModelGuessSchema>

export const photoModelCarSchema = z.object({
  /** The car's box as 0-1 fractions of the photo. */
  box: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
  kind: z.string().nullable().optional(),
  /** Best first, at least one. */
  guesses: z.array(photoModelGuessSchema).min(1)
})
export type PhotoModelCar = z.infer<typeof photoModelCarSchema>

export const photoModelsResponseSchema = z.object({ cars: z.array(photoModelCarSchema) })
export type PhotoModelsResponse = z.infer<typeof photoModelsResponseSchema>

/** Drops a weak top guess (empty result) and thins the alternatives; `guesses` must be sorted best first. */
export const keepPhotoModelGuesses = <T extends { score: number }>(guesses: T[]): T[] => {
  const [top, ...rest] = guesses
  if (!top || top.score < PHOTO_MODEL_MIN_SCORE) return []
  return [top, ...rest.filter(g => g.score >= PHOTO_MODEL_ALT_MIN_SCORE).slice(0, PHOTO_MODEL_MAX_ALTERNATIVES)]
}

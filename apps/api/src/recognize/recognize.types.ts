import { z } from 'zod'

export type UploadedImage = { buffer: Buffer; mimetype: string }

/** Fractions (0-1) of the image; set by the self-hosted ALPR / OCR only. */
const boxSchema = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })

export const plateReaderResultSchema = z.object({
  plate: z.string().optional(),
  score: z.number().optional(),
  box: boxSchema.optional(),
  /** The car around this plate (self-hosted ALPR only, untrusted JSON: parsed with `photoVehicleSchema` before use). */
  vehicle: z.unknown().optional()
})
export type PlateReaderResult = z.infer<typeof plateReaderResultSchema>

export const plateReaderResponseSchema = z.object({ results: z.array(plateReaderResultSchema).optional() })
export type PlateReaderResponse = z.infer<typeof plateReaderResponseSchema>

/** `box` = fractions (0-1) of the image; set by the self-hosted OCR only. */
export const vinReaderResponseSchema = z.object({
  lines: z.array(z.object({ text: z.string(), score: z.number(), box: boxSchema.optional() })).optional()
})
export type VinReaderResponse = z.infer<typeof vinReaderResponseSchema>

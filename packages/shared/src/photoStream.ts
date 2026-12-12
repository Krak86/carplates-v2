import { z } from 'zod'

/**
 * Live progress of a photo recognition: `POST /api/recognize/plate/local?progress=1` and `/api/recognize/model?progress=1`
 * answer `application/x-ndjson` (one JSON event per line) instead of one JSON body. Own file on purpose (never `schemas.ts`).
 * The last line is always a `result` (the body the plain-JSON call would have returned) or an `error`.
 */

/** Server-side steps in the order the API reaches them. The ALPR container is one call (plate detect + OCR), so `detect` covers both. */
export const PHOTO_SERVER_STEPS = ['detect', 'document', 'registry', 'cars', 'compare'] as const
export type PhotoServerStep = (typeof PHOTO_SERVER_STEPS)[number]

export const photoStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('step'), step: z.enum(PHOTO_SERVER_STEPS) }),
  z.object({ type: z.literal('result'), data: z.unknown() }),
  /** The HTTP status the plain call would have answered with (404 = no plate), and its message. */
  z.object({ type: z.literal('error'), status: z.number().int(), message: z.string() })
])
export type PhotoStreamEvent = z.infer<typeof photoStreamEventSchema>

export const encodePhotoStreamEvent = (event: PhotoStreamEvent): string => `${JSON.stringify(event)}\n`

/** One NDJSON line to an event; a blank or malformed line (or an unknown step of a newer server) is simply skipped. */
export function parsePhotoStreamLine(line: string): PhotoStreamEvent | null {
  if (!line.trim()) return null
  let json: unknown
  try {
    json = JSON.parse(line)
  } catch {
    return null
  }
  const parsed = photoStreamEventSchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

/**
 * The complete lines of `text` after `offset` (a growing response body), and the new offset. With `final` the unterminated
 * tail counts as a line too.
 */
export function drainNdjson(text: string, offset: number, final = false): { lines: string[]; offset: number } {
  const lines: string[] = []
  let at = offset
  for (let nl = text.indexOf('\n', at); nl !== -1; nl = text.indexOf('\n', at)) {
    lines.push(text.slice(at, nl))
    at = nl + 1
  }
  if (final && at < text.length) {
    lines.push(text.slice(at))
    at = text.length
  }
  return { lines, offset: at }
}

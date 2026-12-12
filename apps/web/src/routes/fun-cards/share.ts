import { z } from 'zod'

import { clampStyle } from './helpers'
import { cardStyleSchema } from './storage'
import type { CardStyle, DocKind, Fields } from './types'

/** Longest accepted `c=` value: a full licence (~30 fields) encodes to ~2-3 KB, anything bigger is not ours. */
export const MAX_SHARE_LENGTH = 8000

/** What a share link carries: the look, the text and the id of a bundled avatar. An uploaded photo never travels. */
export type SharedCard = { style: CardStyle; fields: Fields; avatar: string | null }

const sharedSchema = z.object({
  s: cardStyleSchema,
  f: z.record(z.string().max(64), z.string().max(200)),
  a: z
    .string()
    .max(40)
    .regex(/^[\w.-]+$/)
    .nullish()
    .catch(null)
})

function toBase64Url(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function fromBase64Url(value: string): string {
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
  return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)))
}

export function encodeShare(card: SharedCard): string {
  const fields = Object.fromEntries(Object.entries(card.fields).filter(([, value]) => value !== ''))
  return toBase64Url(JSON.stringify({ s: card.style, f: fields, a: card.avatar }))
}

/** Untrusted input (a pasted link): anything unreadable is `null`, a bad style value falls back to its default. */
export function decodeShare(value: string | undefined): SharedCard | null {
  if (!value || value.length > MAX_SHARE_LENGTH) return null
  try {
    const parsed = sharedSchema.safeParse(JSON.parse(fromBase64Url(value)))
    if (!parsed.success) return null
    return { style: clampStyle(parsed.data.s), fields: parsed.data.f, avatar: parsed.data.a ?? null }
  } catch {
    return null
  }
}

export function shareUrl(origin: string, doc: DocKind, card: SharedCard): string {
  return `${origin}/fun-cards?doc=${doc}&c=${encodeShare(card)}`
}

import type { FunCard } from '@carplates/shared'

import { parseStyle } from './storage'
import { DOC_KINDS, type CardStyle, type DocKind, type Fields } from './types'

export type CardsByDoc = Record<DocKind, Fields>

/** The account copy of the editor: one card per document kind, each carrying the shared look. The photo is not part of it. */
export function toSyncCards(style: CardStyle, cards: CardsByDoc): FunCard[] {
  return DOC_KINDS.map(doc => ({ doc, style: { ...style }, fields: { ...cards[doc] } }))
}

/** Reads the account copy back; a kind that is missing is `undefined` so the caller keeps its own text for it. */
export function fromSyncCards(list: readonly FunCard[]): { style: CardStyle | null; fields: Partial<CardsByDoc> } {
  const fields: Partial<CardsByDoc> = {}
  for (const card of list) fields[card.doc] = card.fields
  const first = list[0]
  return { style: first ? parseStyle(first.style) : null, fields }
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)])
    )
  return value
}

/** Key-order independent text of a card list, so a copy that came back from the server compares equal to the local one. */
export const cardsSignature = (list: readonly FunCard[] | null | undefined): string =>
  list ? JSON.stringify(canonical(list)) : ''

import { z } from 'zod'

import { clampStyle } from './helpers'
import {
  DEFAULT_STYLE,
  DOC_KINDS,
  FINISHES,
  LABEL_LANGS,
  THEMES,
  WATERMARK_COLORS,
  WATERMARK_CORNERS,
  WATERMARK_STYLES,
  type CardStyle,
  type DocKind,
  type Fields
} from './types'

export const STORAGE_KEY = 'carplates.funCards'

/** Each style value falls back to its default on its own, so an old or hand-edited value never drops the rest. */
export const cardStyleSchema = z.object({
  finish: z.enum(FINISHES).catch(DEFAULT_STYLE.finish),
  theme: z.enum(THEMES).catch(DEFAULT_STYLE.theme),
  labels: z.enum(LABEL_LANGS).catch(DEFAULT_STYLE.labels),
  watermark: z.enum(WATERMARK_STYLES).catch(DEFAULT_STYLE.watermark),
  watermarkColor: z.enum(WATERMARK_COLORS).catch(DEFAULT_STYLE.watermarkColor),
  watermarkCorner: z.enum(WATERMARK_CORNERS).catch(DEFAULT_STYLE.watermarkCorner),
  funTitle: z.boolean().catch(DEFAULT_STYLE.funTitle),
  watermarkOpacity: z.number().catch(DEFAULT_STYLE.watermarkOpacity),
  gloss: z.number().catch(DEFAULT_STYLE.gloss),
  wear: z.number().catch(DEFAULT_STYLE.wear),
  signature: z.boolean().catch(DEFAULT_STYLE.signature),
  grayscale: z.boolean().catch(DEFAULT_STYLE.grayscale)
})

const fieldsSchema = z.record(z.string().max(64), z.string().max(200))

const storedSchema = z.object({
  style: cardStyleSchema.optional(),
  fields: z.partialRecord(z.enum(DOC_KINDS), fieldsSchema).optional()
})

export type Stored = { style: CardStyle | null; fields: Partial<Record<DocKind, Fields>> }

export function parseStyle(raw: unknown): CardStyle {
  const parsed = cardStyleSchema.safeParse(raw)
  return parsed.success ? clampStyle(parsed.data) : DEFAULT_STYLE
}

/** The guest copy in localStorage; anything unreadable is an empty state. */
export function loadStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = storedSchema.safeParse(raw ? JSON.parse(raw) : null)
    if (!parsed.success) return { style: null, fields: {} }
    return { style: parsed.data.style ? clampStyle(parsed.data.style) : null, fields: parsed.data.fields ?? {} }
  } catch {
    return { style: null, fields: {} }
  }
}

export function saveStored(style: CardStyle, fields: Partial<Record<DocKind, Fields>>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ style, fields }))
  } catch {
    // private mode or a full quota: the card just is not remembered
  }
}

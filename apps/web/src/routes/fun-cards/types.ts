export const DOC_KINDS = ['licence', 'registration', 'policy'] as const
export type DocKind = (typeof DOC_KINDS)[number]
export const DEFAULT_DOC_KIND: DocKind = 'licence'

/** Licence categories in the order the card prints them. */
export const CATEGORIES = ['A1', 'A', 'B1', 'B', 'C1', 'C', 'D1', 'D', 'BE', 'C1E', 'CE', 'D1E', 'DE', 'T'] as const
export type Category = (typeof CATEGORIES)[number]

export const WATERMARK_STYLES = ['tiled', 'stamp', 'ribbon', 'corner', 'strip'] as const
export type WatermarkStyle = (typeof WATERMARK_STYLES)[number]
/** Where the quiet styles ('corner' badge, 'strip' along the top or bottom edge) sit: top / bottom + left / right. */
export const WATERMARK_CORNERS = ['br', 'bl', 'tr', 'tl'] as const
export type WatermarkCorner = (typeof WATERMARK_CORNERS)[number]
export const WATERMARK_COLORS = ['red', 'blue', 'grey'] as const
export type WatermarkColor = (typeof WATERMARK_COLORS)[number]
/** The watermark opacity stays inside this range (percent): there is no way to switch it off. */
export const WATERMARK_OPACITY = { min: 35, max: 70 } as const

export const FINISHES = ['plastic', 'paper', 'worn'] as const
export type Finish = (typeof FINISHES)[number]
export const THEMES = ['blue', 'green', 'sand', 'grey'] as const
export type Theme = (typeof THEMES)[number]
export const LABEL_LANGS = ['ua-en', 'ua-en-fr', 'ua'] as const
export type LabelLang = (typeof LABEL_LANGS)[number]

export type FieldType = 'bi' | 'text' | 'date' | 'code'
export type FieldDef = { key: string; type: FieldType }

/** Card text: one flat string map per document (`<key>` + `<key>Lat` for Cyrillic / Latin pairs), so it syncs as plain strings. */
export type Fields = Record<string, string>

export type CardStyle = {
  finish: Finish
  theme: Theme
  labels: LabelLang
  watermark: WatermarkStyle
  watermarkColor: WatermarkColor
  watermarkCorner: WatermarkCorner
  /** Title band reads "carsua FUN CARD" (true) or just the "carsua" brand (false). */
  funTitle: boolean
  /** Percent, clamped to `WATERMARK_OPACITY`. */
  watermarkOpacity: number
  /** 0-100 */
  gloss: number
  /** 0-100 */
  wear: number
  signature: boolean
  grayscale: boolean
}

export const DEFAULT_STYLE: CardStyle = {
  finish: 'plastic',
  theme: 'blue',
  labels: 'ua-en',
  watermark: 'tiled',
  watermarkColor: 'red',
  watermarkCorner: 'br',
  funTitle: true,
  watermarkOpacity: 50,
  gloss: 40,
  wear: 0,
  signature: true,
  grayscale: false
}

/** Photo lighting, applied on canvas before the photo is drawn. */
export type PhotoAdjust = {
  autoLevels: boolean
  brightness: number
  contrast: number
  /** -100 (cooler) .. 100 (warmer) */
  warmth: number
  /** -100 .. 100 */
  saturation: number
}
export const DEFAULT_PHOTO_ADJUST: PhotoAdjust = {
  autoLevels: true,
  brightness: 0,
  contrast: 0,
  warmth: 0,
  saturation: 0
}

/** What stands behind the person; `original` keeps the photo as it is. */
export const PHOTO_BACKGROUNDS = ['original', 'white', 'grey', 'blue'] as const
export type PhotoBackground = (typeof PHOTO_BACKGROUNDS)[number]
export type Rgb = readonly [number, number, number]
export const BACKGROUND_COLOURS: Record<Exclude<PhotoBackground, 'original'>, Rgb> = {
  white: [255, 255, 255],
  grey: [214, 217, 222],
  blue: [172, 204, 240]
}

export type FunCardState = {
  doc: DocKind
  style: CardStyle
  /** Per document, so switching tabs keeps what was typed. */
  fields: Record<DocKind, Fields>
}

/** Text the card always prints, in every render and export. */
export const WATERMARK_TEXT = 'ЗРАЗОК · SPECIMEN · НЕ Є ДОКУМЕНТОМ · carsua.app'
export const TITLE_BAND = 'carsua FUN CARD'
/** The brand stays in the title band even when "FUN CARD" is hidden. */
export const TITLE_BRAND = 'carsua'
export const NOVELTY_NOTE = 'Novelty image, not a document'

/** A crop rectangle in source-image pixels. */
export type CropRect = { x: number; y: number; width: number; height: number }

/** Photo slot of the card: width / height. */
export const PHOTO_ASPECT = 3 / 4

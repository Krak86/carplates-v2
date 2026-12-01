export type UploadedImage = { buffer: Buffer; mimetype: string }

export interface PlateReaderResult {
  plate?: string
  score?: number
  /** Fractions (0-1) of the image; set by the self-hosted ALPR only. */
  box?: { x: number; y: number; w: number; h: number }
  /** The car around this plate (self-hosted ALPR only, untrusted JSON: parsed with `photoVehicleSchema` before use). */
  vehicle?: unknown
}

export interface PlateReaderResponse {
  results?: PlateReaderResult[]
}

export interface VinReaderResponse {
  /** `box` = fractions (0-1) of the image; set by the self-hosted OCR only. */
  lines?: { text: string; score: number; box?: { x: number; y: number; w: number; h: number } }[]
}

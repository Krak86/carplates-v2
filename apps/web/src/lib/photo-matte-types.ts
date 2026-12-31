// Message contract between photo-matte.ts and photo-matte.worker.ts.

export type MatteRequest = { id: number; frame: ImageBitmap }

export type MatteResponse =
  /** One byte per pixel of the sent frame: 0 = background, 255 = person. */
  { type: 'matte'; id: number; alpha: Uint8ClampedArray } | { type: 'error'; id: number; message: string }

/** MODNet portrait matting (Apache-2.0), int8 export from `Xenova/modnet`, served to the browser. */
export const MATTE_MODEL_URL = '/models/modnet-q8.onnx'
/** Shown before the first run. */
export const MATTE_DOWNLOAD_MB = 7
/** The model input for a 3:4 crop: 512 on the short side would be 512x683; this is the multiple-of-32 size below it. */
export const MATTE_WIDTH = 384
export const MATTE_HEIGHT = 512

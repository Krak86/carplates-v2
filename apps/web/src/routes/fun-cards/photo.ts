import { applyPhotoAdjust, centreCrop, faceCrop } from './helpers'
import { PHOTO_ASPECT, type CropRect, type PhotoAdjust } from './types'

/** The photo slot is drawn at 255x340 on the card; the working canvas is bigger so the export stays sharp. */
const OUTPUT_HEIGHT = 480
/** Uploads are shrunk to this long side before they are kept: smaller storage, cheaper crop, and the re-encode drops EXIF / GPS. */
const MAX_SIDE = 1600
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

// Shape Detection API: Chromium behind a flag / on some platforms, not in the DOM lib types.
type FaceDetectorLike = { detect: (image: CanvasImageSource) => Promise<{ boundingBox: DOMRectReadOnly }[]> }
type FaceDetectorCtor = new (options?: { maxDetectedFaces?: number; fastMode?: boolean }) => FaceDetectorLike

export function decodeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = (): void => resolve(image)
    image.onerror = (): void => reject(new Error('Image failed to decode'))
    image.src = src
  })
}

/** Re-encodes an image as a JPEG of at most `MAX_SIDE` pixels. */
export function imageToBlob(image: HTMLImageElement): Promise<Blob> {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale)
  canvas.height = Math.round(image.naturalHeight * scale)
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Image failed to encode'))), 'image/jpeg', 0.92)
  })
}

/** The face box from the browser FaceDetector, or null when it is missing, finds nothing or throws. */
async function detectFace(image: HTMLImageElement): Promise<CropRect | null> {
  const Detector = (globalThis as { FaceDetector?: FaceDetectorCtor }).FaceDetector
  if (!Detector) return null
  try {
    const faces = await new Detector({ maxDetectedFaces: 1, fastMode: true }).detect(image)
    const box = faces[0]?.boundingBox
    return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null
  } catch {
    return null
  }
}

/** Auto-crop: around the detected face when the browser can, else the centre 3:4. */
export async function initialCrop(image: HTMLImageElement): Promise<CropRect> {
  const face = await detectFace(image)
  return face
    ? faceCrop(face, image.naturalWidth, image.naturalHeight)
    : centreCrop(image.naturalWidth, image.naturalHeight)
}

/** The cropped, lit photo as a 3:4 canvas: ready for `renderCard` (grayscale is applied here, not by the renderer). */
export function makePhotoCanvas(
  image: HTMLImageElement,
  area: CropRect,
  adjust: PhotoAdjust,
  grayscale: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(OUTPUT_HEIGHT * PHOTO_ASPECT)
  canvas.height = OUTPUT_HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return canvas
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  applyPhotoAdjust(pixels, adjust, grayscale)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

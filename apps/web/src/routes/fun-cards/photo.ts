import { applyBackground, applyPhotoAdjust, suggestAdjust } from './helpers'
import { PHOTO_ASPECT, type CropRect, type PhotoAdjust, type Rgb } from './types'

/** The photo slot is drawn at 255x340 on the card; the working canvas is bigger so the export stays sharp. */
const OUTPUT_HEIGHT = 480
/** Uploads are shrunk to this long side before they are kept: smaller storage, cheaper crop, and the re-encode drops EXIF / GPS. */
const MAX_SIDE = 1600
const THUMB_SIZE = 96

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

/** A small square picture of one face, for the picker list. */
export function faceThumb(image: HTMLImageElement, face: CropRect): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = THUMB_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  // Some margin around the box, so the thumbnail reads as a person.
  const side = Math.min(Math.max(face.width, face.height) * 1.3, image.naturalWidth, image.naturalHeight)
  const x = Math.min(Math.max(face.x + face.width / 2 - side / 2, 0), image.naturalWidth - side)
  const y = Math.min(Math.max(face.y + face.height / 2 - side / 2, 0), image.naturalHeight - side)
  ctx.drawImage(image, x, y, side, side, 0, 0, THUMB_SIZE, THUMB_SIZE)
  return canvas.toDataURL('image/jpeg', 0.85)
}

/** The crop drawn to the 3:4 working canvas. */
function drawCrop(image: HTMLImageElement, area: CropRect) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(OUTPUT_HEIGHT * PHOTO_ASPECT)
  canvas.height = OUTPUT_HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx?.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  return { canvas, ctx }
}

/** The unadjusted crop, the size of the card photo: what the background matte is computed from. */
export function cropForMatte(image: HTMLImageElement, area: CropRect): HTMLCanvasElement {
  return drawCrop(image, area).canvas
}

/** The cropped, lit photo as a 3:4 canvas: ready for `renderCard` (grayscale is applied here, not by the renderer). */
export function makePhotoCanvas(
  image: HTMLImageElement,
  area: CropRect,
  adjust: PhotoAdjust,
  grayscale: boolean,
  cut?: { alpha: ArrayLike<number>; colour: Rgb }
): HTMLCanvasElement {
  const { canvas, ctx } = drawCrop(image, area)
  if (!ctx) return canvas
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  applyPhotoAdjust(pixels, adjust, grayscale)
  // After the lighting, so the sliders do not tint the new background.
  if (cut) applyBackground(pixels, cut.alpha, cut.colour, grayscale)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

/** Colour values for the auto button, measured on the unadjusted crop; `face` is in source pixels. */
export function autoColorFor(image: HTMLImageElement, area: CropRect, face: CropRect | null): PhotoAdjust | null {
  const { canvas, ctx } = drawCrop(image, area)
  if (!ctx) return null
  const scale = canvas.height / area.height
  return suggestAdjust(
    ctx.getImageData(0, 0, canvas.width, canvas.height),
    face && {
      x: (face.x - area.x) * scale,
      y: (face.y - area.y) * scale,
      width: face.width * scale,
      height: face.height * scale
    }
  )
}

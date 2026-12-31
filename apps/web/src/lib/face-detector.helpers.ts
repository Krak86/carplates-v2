// Pure YuNet output decoding: no runtime imports, so it is testable without a worker.
import { FACE_INPUT_SIZE, FACE_MIN_SCORE, FACE_NMS_IOU, FACE_STRIDES, type FaceBox } from './face-detector-types'

/** How the source image sits inside the square model input. */
export type Letterbox = { ratio: number; dx: number; dy: number; width: number; height: number }

export function letterbox(width: number, height: number): Letterbox {
  const ratio = Math.min(FACE_INPUT_SIZE / width, FACE_INPUT_SIZE / height)
  return {
    ratio,
    dx: (FACE_INPUT_SIZE - Math.round(width * ratio)) / 2,
    dy: (FACE_INPUT_SIZE - Math.round(height * ratio)) / 2,
    width,
    height
  }
}

function iou(a: FaceBox, b: FaceBox): number {
  const w = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const h = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  const overlap = w * h
  return overlap / (a.width * a.height + b.width * b.height - overlap)
}

/**
 * Faces in source-image pixels, largest first. `outputs` are the model's `cls_<stride>`, `obj_<stride>` and
 * `bbox_<stride>` tensors: one cell per grid position, row by row.
 */
export function decodeYunet(outputs: Record<string, ArrayLike<number> | undefined>, box: Letterbox): FaceBox[] {
  const found: FaceBox[] = []
  for (const stride of FACE_STRIDES) {
    const cls = outputs[`cls_${stride}`]
    const obj = outputs[`obj_${stride}`]
    const bbox = outputs[`bbox_${stride}`]
    if (!cls || !obj || !bbox) continue
    const cells = FACE_INPUT_SIZE / stride
    for (let i = 0; i < cells * cells; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, cls[i] ?? 0)) * Math.min(1, Math.max(0, obj[i] ?? 0)))
      if (score < FACE_MIN_SCORE) continue
      const cx = ((i % cells) + (bbox[i * 4] ?? 0)) * stride
      const cy = (Math.floor(i / cells) + (bbox[i * 4 + 1] ?? 0)) * stride
      const w = Math.exp(bbox[i * 4 + 2] ?? 0) * stride
      const h = Math.exp(bbox[i * 4 + 3] ?? 0) * stride
      const x = Math.max(0, (cx - w / 2 - box.dx) / box.ratio)
      const y = Math.max(0, (cy - h / 2 - box.dy) / box.ratio)
      const right = Math.min(box.width, (cx + w / 2 - box.dx) / box.ratio)
      const bottom = Math.min(box.height, (cy + h / 2 - box.dy) / box.ratio)
      if (right - x >= 1 && bottom - y >= 1) found.push({ x, y, width: right - x, height: bottom - y, score })
    }
  }
  // Non-maximum suppression: the best-scored box of every overlapping group stays.
  const kept: FaceBox[] = []
  for (const face of found.sort((a, b) => b.score - a.score)) {
    if (kept.every(other => iou(other, face) < FACE_NMS_IOU)) kept.push(face)
  }
  return kept.sort((a, b) => b.width * b.height - a.width * a.height)
}

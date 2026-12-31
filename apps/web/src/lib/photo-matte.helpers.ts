// Pure pre- and post-processing of the matting model: no runtime imports, so it is testable without a worker.

/** RGBA pixels as the model reads them: RGB planes, each value mapped to -1..1. */
export function toModelInput(rgba: ArrayLike<number>, width: number, height: number): Float32Array {
  const plane = width * height
  const input = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++)
    for (let c = 0; c < 3; c++) input[c * plane + i] = ((rgba[i * 4 + c] ?? 0) / 255 - 0.5) / 0.5
  return input
}

/** The model's 0..1 matte, bilinearly resampled to `width` x `height` as bytes. */
export function toAlpha(
  matte: ArrayLike<number>,
  matteWidth: number,
  matteHeight: number,
  width: number,
  height: number
): Uint8ClampedArray {
  const alpha = new Uint8ClampedArray(width * height)
  const at = (x: number, y: number): number => matte[y * matteWidth + x] ?? 0
  for (let y = 0; y < height; y++) {
    const sy = Math.min(Math.max(((y + 0.5) * matteHeight) / height - 0.5, 0), matteHeight - 1)
    const y0 = Math.floor(sy)
    const y1 = Math.min(y0 + 1, matteHeight - 1)
    for (let x = 0; x < width; x++) {
      const sx = Math.min(Math.max(((x + 0.5) * matteWidth) / width - 0.5, 0), matteWidth - 1)
      const x0 = Math.floor(sx)
      const x1 = Math.min(x0 + 1, matteWidth - 1)
      const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * (sx - x0)
      const bottom = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * (sx - x0)
      alpha[y * width + x] = (top + (bottom - top) * (sy - y0)) * 255
    }
  }
  return alpha
}

/** Below this share of the crop there is no person to keep: the model is made for portraits. */
const MIN_COVERAGE = 0.15

export function hasSubject(alpha: ArrayLike<number>): boolean {
  let sum = 0
  for (let i = 0; i < alpha.length; i++) sum += alpha[i] ?? 0
  return sum / (alpha.length * 255) >= MIN_COVERAGE
}

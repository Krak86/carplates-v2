import { renderToCanvas, type CardPhoto, type RenderInput } from './render'

/** Output size of the scan: a landscape "phone photo" of a desk. */
export const SCAN_SIZE = { width: 1600, height: 1120 } as const

export type Point = { x: number; y: number }
export type Quad = { tl: Point; tr: Point; br: Point; bl: Point }
/** `ctx.setTransform` arguments: dest = [a c e; b d f] * (x, y, 1). */
export type Matrix = readonly [number, number, number, number, number, number]
export type Strip = { sy: number; sh: number; matrix: Matrix }

/** Seeded PRNG (mulberry32): a scan is deterministic for a seed, so tests and re-exports agree. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const lerpPoint = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) })
const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Where the card lands on the desk: centred, a little rotated, with the far (top) edge shorter than the near one so it
 * reads as photographed from an angle. The aspect ratio of the flat card is kept at the middle of the quad.
 */
export function scanQuad(
  canvasW: number,
  canvasH: number,
  cardAspect: number,
  random: () => number,
  fill = 0.74
): Quad {
  const w = canvasW * fill
  const h = w / cardAspect
  const keystone = 0.06 + random() * 0.08 // how much shorter the top edge is, as a share of the width
  const skew = (random() - 0.5) * 0.05 // horizontal lean of the top edge
  const rotate = ((random() - 0.5) * 7 * Math.PI) / 180
  const cx = canvasW / 2
  const cy = canvasH / 2
  const corners: Point[] = [
    { x: -w / 2 + (w * keystone) / 2 + w * skew, y: -h / 2 },
    { x: w / 2 - (w * keystone) / 2 + w * skew, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 }
  ]
  const [tl, tr, br, bl] = corners.map(p => ({
    x: cx + p.x * Math.cos(rotate) - p.y * Math.sin(rotate),
    y: cy + p.x * Math.sin(rotate) + p.y * Math.cos(rotate)
  })) as [Point, Point, Point, Point]
  return { tl, tr, br, bl }
}

/**
 * Perspective along the card's height: with the far edge shorter, rows near the viewer cover more of the picture, so
 * the source row `t` (0..1 from the top) lands at `s` of the way down the quad. `k` is near-width / far-width.
 */
export function perspectiveFraction(t: number, k: number): number {
  return (t * k) / (1 + t * (k - 1))
}

/**
 * Slices the flat card into `rows` horizontal strips; each strip is drawn with its own affine transform that squeezes
 * it between the quad's slanted left and right edges. Strips overlap by one source pixel so no seams show.
 */
export function warpStrips(width: number, height: number, quad: Quad, rows: number): Strip[] {
  const k = dist(quad.bl, quad.br) / dist(quad.tl, quad.tr)
  const strips: Strip[] = []
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows
    const t1 = (i + 1) / rows
    const s0 = perspectiveFraction(t0, k)
    const s1 = perspectiveFraction(t1, k)
    const left0 = lerpPoint(quad.tl, quad.bl, s0)
    const right0 = lerpPoint(quad.tr, quad.br, s0)
    const left1 = lerpPoint(quad.tl, quad.bl, s1)
    const sy = t0 * height
    const sh = Math.min(height - sy, (t1 - t0) * height + 1)
    const stripH = (t1 - t0) * height
    const a = (right0.x - left0.x) / width
    const b = (right0.y - left0.y) / width
    const c = (left1.x - left0.x) / stripH
    const d = (left1.y - left0.y) / stripH
    strips.push({ sy, sh, matrix: [a, b, c, d, left0.x - c * sy, left0.y - d * sy] })
  }
  return strips
}

/** Adds monochrome grain to RGBA bytes in place: `amount` is the peak deviation per channel (0-255). */
export function addNoise(data: Uint8ClampedArray, amount: number, random: () => number): void {
  for (let i = 0; i < data.length; i += 4) {
    const n = (random() - 0.5) * 2 * amount
    data[i] = (data[i] ?? 0) + n
    data[i + 1] = (data[i + 1] ?? 0) + n
    data[i + 2] = (data[i + 2] ?? 0) + n
    data[i + 3] = 255
  }
}

function quadPath(ctx: CanvasRenderingContext2D, q: Quad): void {
  ctx.beginPath()
  ctx.moveTo(q.tl.x, q.tl.y)
  ctx.lineTo(q.tr.x, q.tr.y)
  ctx.lineTo(q.br.x, q.br.y)
  ctx.lineTo(q.bl.x, q.bl.y)
  ctx.closePath()
}

function drawDesk(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  const desk = ctx.createLinearGradient(0, 0, w, h)
  desk.addColorStop(0, '#6b5640')
  desk.addColorStop(0.55, '#8a7258')
  desk.addColorStop(1, '#5a4733')
  ctx.fillStyle = desk
  ctx.fillRect(0, 0, w, h)
  // Wood grain: long faint strokes.
  for (let i = 0; i < 90; i++) {
    const y = random() * h
    ctx.strokeStyle = random() < 0.5 ? 'rgba(255, 235, 200, 0.06)' : 'rgba(30, 20, 10, 0.1)'
    ctx.lineWidth = 1 + random() * 3
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(
      w * 0.3,
      y + (random() - 0.5) * 30,
      w * 0.7,
      y + (random() - 0.5) * 30,
      w,
      y + (random() - 0.5) * 20
    )
    ctx.stroke()
  }
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.7)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.45)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, w, h)
}

function drawGlare(ctx: CanvasRenderingContext2D, quad: Quad): void {
  ctx.save()
  quadPath(ctx, quad)
  ctx.clip()
  const x = lerp(quad.tl.x, quad.tr.x, 0.3)
  const y = lerp(quad.tl.y, quad.bl.y, 0.25)
  const glare = ctx.createRadialGradient(x, y, 0, x, y, dist(quad.tl, quad.tr) * 0.55)
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.5)')
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = glare
  ctx.fillRect(0, 0, SCAN_SIZE.width, SCAN_SIZE.height)
  ctx.restore()
}

function drawNoise(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  const tile = document.createElement('canvas')
  tile.width = 160
  tile.height = 160
  const tileCtx = tile.getContext('2d')
  if (!tileCtx) return
  const image = tileCtx.createImageData(tile.width, tile.height)
  addNoise(image.data, 26, random)
  tileCtx.putImageData(image, 0, 0)
  const pattern = ctx.createPattern(tile, 'repeat')
  if (!pattern) return
  ctx.save()
  ctx.globalAlpha = 0.16
  ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = pattern
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/**
 * The "scan": the flat card, watermark included (it comes from `renderToCanvas`, so there is no way in here to skip it),
 * laid on a desk with a perspective warp, a drop shadow, glare and grain, like a phone photo of the card.
 */
export function renderScan(input: RenderInput, photo: CardPhoto, seed = 1): HTMLCanvasElement {
  const card = renderToCanvas(input, photo)
  const random = seededRandom(seed)
  const { width, height } = SCAN_SIZE
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('no 2d canvas')

  drawDesk(ctx, width, height, random)
  const quad = scanQuad(width, height, card.width / card.height, random, input.doc === 'policy' ? 0.7 : 0.74)

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetX = 14
  ctx.shadowOffsetY = 26
  ctx.fillStyle = '#000000'
  quadPath(ctx, quad)
  ctx.fill()
  ctx.restore()

  ctx.save()
  quadPath(ctx, quad)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  for (const { sy, sh, matrix } of warpStrips(card.width, card.height, quad, 320)) {
    ctx.setTransform(...matrix)
    ctx.drawImage(card, 0, sy, card.width, sh, 0, sy, card.width, sh)
  }
  ctx.restore()

  drawGlare(ctx, quad)
  drawNoise(ctx, width, height, random)
  return out
}

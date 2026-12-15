import type { StatCardSpec } from './helpers'

/** 1200 x 630: the usual link-preview ratio, so the image also works as a chat or social post. */
export const STAT_CARD_SIZE = { width: 1200, height: 630 } as const

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const ACCENT = { fuel: ['#0f766e', '#134e4a'], km: ['#1d4ed8', '#1e3a8a'] } as const

/** Greedy word wrap into at most `maxLines` lines (the last one gets an ellipsis when text is left). */
export function wrapText(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = []
  let current = ''
  const words = text.split(/\s+/).filter(Boolean)
  for (const [i, word] of words.entries()) {
    const next = current ? `${current} ${word}` : word
    if (measure(next) <= maxWidth || !current) {
      current = next
      continue
    }
    if (lines.length === maxLines - 1)
      return [...lines, ellipsize(measure, [current, ...words.slice(i)].join(' '), maxWidth)]
    lines.push(current)
    current = word
  }
  if (current) lines.push(current)
  return lines
}

function ellipsize(measure: (text: string) => number, text: string, maxWidth: number): string {
  if (measure(text) <= maxWidth) return text
  let out = text
  while (out.length > 1 && measure(`${out}…`) > maxWidth) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}

/** Draws the card on `ctx` at `STAT_CARD_SIZE`. Always ends with the carsua.app mark. */
export function drawStatCard(ctx: CanvasRenderingContext2D, spec: StatCardSpec): void {
  const { width: w, height: h } = STAT_CARD_SIZE
  const [from, to] = ACCENT[spec.kind]
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, from)
  bg.addColorStop(1, to)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const pad = 72
  const text = (value: string, x: number, y: number, size: number, weight = 400, alpha = 1): void => {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.fillStyle = `rgba(255,255,255,${alpha})`
    ctx.fillText(value, x, y)
  }
  const measure = (value: string): number => ctx.measureText(value).width

  ctx.textBaseline = 'alphabetic'
  text(spec.title.toUpperCase(), pad, 96, 30, 700, 0.75)
  ctx.font = `700 54px ${FONT}`
  text(ellipsize(measure, spec.name, w - pad * 2), pad, 172, 54, 700)

  ctx.font = `800 190px ${FONT}`
  const bigWidth = measure(spec.big)
  text(spec.big, pad, 360, 190, 800)
  text(spec.unit, pad + bigWidth + 24, 360, 46, 600, 0.9)

  if (spec.pill) {
    ctx.font = `700 36px ${FONT}`
    const pillW = measure(spec.pill) + 48
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.beginPath()
    ctx.roundRect(pad, 392, pillW, 60, 30)
    ctx.fill()
    text(spec.pill, pad + 24, 433, 36, 700)
  }

  let y = spec.pill ? 500 : 440
  ctx.font = `400 32px ${FONT}`
  for (const line of spec.lines) {
    for (const part of wrapText(measure, line, w - pad * 2, 2)) {
      text(part, pad, y, 32, 400, 0.92)
      y += 42
    }
  }

  text(ellipsize(measure, spec.source, w - pad * 2 - 220), pad, h - 40, 24, 400, 0.7)
  ctx.textAlign = 'right'
  text('carsua.app', w - pad, h - 40, 32, 700)
  ctx.textAlign = 'left'
}

/** Renders a spec to a PNG blob. */
export function renderStatCard(spec: StatCardSpec): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = STAT_CARD_SIZE.width
  canvas.height = STAT_CARD_SIZE.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.reject(new Error('no 2d context'))
  drawStatCard(ctx, spec)
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png')
  )
}

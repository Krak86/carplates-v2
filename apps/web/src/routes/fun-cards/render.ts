import { normalizePlate, REGIONS } from '@carplates/shared'

import { catKey, FIELD_DEFS, isHidden, latKey, selectedCategories } from './helpers'
import {
  CATEGORIES,
  TITLE_BAND,
  TITLE_BRAND,
  WATERMARK_OPACITY,
  WATERMARK_TEXT,
  type CardStyle,
  type DocKind,
  type Fields,
  type LabelLang,
  type Theme,
  type WatermarkColor
} from './types'

/** ID-1 (85.6 x 54 mm) at ~300 dpi for the licence and техпаспорт, A6-ish landscape paper for the policy. */
export const CARD_SIZE: Readonly<Record<DocKind, { width: number; height: number }>> = {
  licence: { width: 1011, height: 638 },
  registration: { width: 1011, height: 638 },
  policy: { width: 1240, height: 874 }
}

export type RenderInput = { doc: DocKind; fields: Fields; style: CardStyle }
/** A ready photo (cropped 3:4, lighting and grayscale already applied) or null for the silhouette. */
export type CardPhoto = CanvasImageSource | null

type Palette = { bg0: string; bg1: string; ink: string; muted: string; band: string; bandInk: string }
const PALETTES: Readonly<Record<Theme, Palette>> = {
  blue: { bg0: '#e8f0fb', bg1: '#c9dcf5', ink: '#10233f', muted: '#4a6283', band: '#1f4e9f', bandInk: '#ffffff' },
  green: { bg0: '#e9f5ea', bg1: '#c8e5cb', ink: '#13301a', muted: '#4d6e53', band: '#2d7a3a', bandInk: '#ffffff' },
  sand: { bg0: '#f6efdf', bg1: '#e8d9b5', ink: '#33260d', muted: '#7a6641', band: '#9a6b16', bandInk: '#ffffff' },
  grey: { bg0: '#efefef', bg1: '#d2d2d2', ink: '#1c1c1c', muted: '#666666', band: '#444444', bandInk: '#ffffff' }
}
const WATERMARK_RGB: Readonly<Record<WatermarkColor, string>> = {
  red: '192, 32, 42',
  blue: '31, 63, 159',
  grey: '60, 60, 60'
}

const SANS = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif'
const SCRIPT = '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive'

// [ua, en, fr]; fr falls back to en where the real licence has no such line.
const LABELS: Readonly<Record<string, readonly [string, string, string?]>> = {
  licenceTitle: ['ПОСВІДЧЕННЯ ВОДІЯ', 'DRIVING LICENCE', 'PERMIS DE CONDUIRE'],
  registrationTitle: ['СВІДОЦТВО ПРО РЕЄСТРАЦІЮ', 'VEHICLE REGISTRATION'],
  policyTitle: ['ПОЛІС ОСЦПВ', 'MOTOR LIABILITY POLICY'],
  surname: ['Прізвище', 'Surname', 'Nom'],
  name: ['Ім’я', 'Given names', 'Prénoms'],
  birth: ['Дата народження', 'Date of birth', 'Date de naissance'],
  birthPlace: ['Місце народження', 'Place of birth', 'Lieu de naissance'],
  issued: ['Дата видачі', 'Issued', 'Délivré le'],
  expires: ['Дійсне до', 'Valid until', 'Valable jusqu’au'],
  issuer: ['Орган видачі', 'Issuing authority', 'Autorité'],
  number: ['Номер', 'Number', 'Numéro'],
  categories: ['Категорії', 'Categories', 'Catégories'],
  plate: ['Номерний знак', 'Plate'],
  brand: ['Марка', 'Make'],
  model: ['Модель', 'Model'],
  year: ['Рік випуску', 'Year'],
  color: ['Колір', 'Colour'],
  owner: ['Власник', 'Owner'],
  vin: ['VIN / ідентифікатор', 'VIN / ID'],
  regDate: ['Дата реєстрації', 'Registered'],
  fuel: ['Паливо', 'Fuel'],
  body: ['Кузов', 'Body'],
  engine: ['Об’єм двигуна, см³', 'Engine, cc'],
  mass: ['Маса без навантаження, кг', 'Unladen mass, kg'],
  seats: ['Місць', 'Seats'],
  insurer: ['Страховик', 'Insurer'],
  policyNo: ['Номер полісу', 'Policy no.'],
  holder: ['Страхувальник', 'Policyholder'],
  start: ['Початок дії', 'From'],
  end: ['Кінець дії', 'Until'],
  bonus: ['Бонус-малус', 'Bonus-malus']
}

/** The label of a field in the languages the card is set to. */
export function labelText(key: string, lang: LabelLang): string {
  const [ua, en, fr] = LABELS[key] ?? [key, key]
  if (lang === 'ua') return ua
  if (lang === 'ua-en-fr') return [ua, en, fr ?? en].filter((text, i, all) => all.indexOf(text) === i).join(' / ')
  return `${ua} / ${en}`
}

/** Dropped from the visual title, never from the watermark: a blank value prints as a dash. */
const show = (value: string | undefined): string => (value?.trim() ? value : '-')

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, style: CardStyle, palette: Palette): void {
  const paper = style.finish === 'paper'
  const gradient = ctx.createLinearGradient(0, 0, w, h)
  gradient.addColorStop(0, paper ? '#fbf8ef' : palette.bg0)
  gradient.addColorStop(1, paper ? '#ece4cf' : palette.bg1)
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, paper ? 6 : 36)
  ctx.fill()
  ctx.save()
  ctx.clip()
  // Fine guilloche-like lines, so it does not look like a blank form.
  ctx.strokeStyle = paper ? 'rgba(120, 100, 60, 0.12)' : 'rgba(255, 255, 255, 0.35)'
  ctx.lineWidth = 1
  for (let y = 90; y < h; y += 9) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(w * 0.3, y - 24, w * 0.6, y + 24, w, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  titleKey: string,
  style: CardStyle,
  palette: Palette
): void {
  const bandH = Math.round(w * 0.07)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, w, bandH, style.finish === 'paper' ? [6, 6, 0, 0] : [36, 36, 0, 0])
  ctx.clip()
  ctx.fillStyle = palette.band
  ctx.fillRect(0, 0, w, bandH)
  ctx.fillStyle = palette.bandInk
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = `700 ${Math.round(bandH * 0.42)}px ${SANS}`
  ctx.fillText(style.funTitle ? TITLE_BAND : TITLE_BRAND, Math.round(w * 0.04), bandH / 2)
  ctx.textAlign = 'right'
  ctx.font = `600 ${Math.round(bandH * 0.3)}px ${SANS}`
  ctx.fillText(labelText(titleKey, style.labels), w - Math.round(w * 0.04), bandH / 2)
  ctx.restore()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

type Cell = { key: string; x: number; y: number; w: number; size: number; lat?: boolean }

function drawCell(ctx: CanvasRenderingContext2D, cell: Cell, fields: Fields, style: CardStyle, palette: Palette): void {
  if (isHidden(fields, cell.key)) return
  const { x, y, size } = cell
  ctx.fillStyle = palette.muted
  ctx.font = `500 ${Math.round(size * 0.52)}px ${SANS}`
  ctx.fillText(labelText(cell.key, style.labels), x, y, cell.w)
  ctx.fillStyle = palette.ink
  ctx.font = `700 ${size}px ${SANS}`
  ctx.fillText(show(fields[cell.key]), x, y + size * 1.25, cell.w)
  if (cell.lat && fields[latKey(cell.key)]) {
    ctx.fillStyle = palette.muted
    ctx.font = `500 ${Math.round(size * 0.8)}px ${SANS}`
    ctx.fillText(fields[latKey(cell.key)] ?? '', x, y + size * 2.25, cell.w)
  }
}

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  photo: CardPhoto,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: Palette
): void {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.clip()
  ctx.fillStyle = '#d9dee6'
  ctx.fillRect(x, y, w, h)
  if (photo) {
    ctx.drawImage(photo, x, y, w, h)
  } else {
    ctx.fillStyle = '#aab3c0'
    ctx.beginPath()
    ctx.arc(x + w / 2, y + h * 0.4, w * 0.22, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x + w / 2, y + h * 0.95, w * 0.42, h * 0.3, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  ctx.strokeStyle = palette.muted
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.stroke()
}

function drawLicence(ctx: CanvasRenderingContext2D, input: RenderInput, photo: CardPhoto, palette: Palette): void {
  const { fields, style } = input
  const { width: w } = CARD_SIZE.licence
  drawBand(ctx, w, 'licenceTitle', style, palette)
  drawPhoto(ctx, photo, 40, 100, 255, 340, palette)
  if (style.signature) {
    ctx.fillStyle = palette.ink
    ctx.font = `italic 44px ${SCRIPT}`
    ctx.fillText(`${fields.nameLat?.charAt(0) ?? ''}. ${fields.surnameLat ?? ''}`.trim(), 48, 490, 240)
    ctx.strokeStyle = palette.muted
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(40, 502)
    ctx.lineTo(295, 502)
    ctx.stroke()
  }
  const x = 330
  const col = w - x - 40
  drawCell(ctx, { key: 'surname', x, y: 108, w: col, size: 34, lat: true }, fields, style, palette)
  drawCell(ctx, { key: 'name', x, y: 202, w: col, size: 34, lat: true }, fields, style, palette)
  drawCell(ctx, { key: 'birth', x, y: 296, w: 200, size: 28 }, fields, style, palette)
  drawCell(ctx, { key: 'birthPlace', x: x + 230, y: 296, w: col - 230, size: 28 }, fields, style, palette)
  drawCell(ctx, { key: 'issued', x, y: 372, w: 200, size: 28 }, fields, style, palette)
  drawCell(ctx, { key: 'expires', x: x + 230, y: 372, w: col - 230, size: 28 }, fields, style, palette)
  drawCell(ctx, { key: 'issuer', x, y: 448, w: 200, size: 24 }, fields, style, palette)
  drawCell(ctx, { key: 'number', x: x + 330, y: 448, w: col - 330, size: 28 }, fields, style, palette)
  drawCategories(ctx, fields, style, palette, 40, 530, w - 80)
}

function drawCategories(
  ctx: CanvasRenderingContext2D,
  fields: Fields,
  style: CardStyle,
  palette: Palette,
  x: number,
  y: number,
  width: number
): void {
  if (isHidden(fields, 'categories')) return
  const chosen = selectedCategories(fields)
  ctx.fillStyle = palette.muted
  ctx.font = `500 15px ${SANS}`
  ctx.fillText(labelText('categories', style.labels), x, y)
  const gap = 8
  const cellW = (width - gap * (CATEGORIES.length - 1)) / CATEGORIES.length
  CATEGORIES.forEach((cat, i) => {
    const cx = x + i * (cellW + gap)
    const on = chosen.includes(cat)
    ctx.fillStyle = on ? palette.band : 'rgba(0, 0, 0, 0.07)'
    ctx.beginPath()
    ctx.roundRect(cx, y + 10, cellW, 52, 8)
    ctx.fill()
    ctx.fillStyle = on ? palette.bandInk : palette.muted
    ctx.textAlign = 'center'
    ctx.font = `700 ${cat.length > 2 ? 16 : 21}px ${SANS}`
    ctx.fillText(cat, cx + cellW / 2, y + 42, cellW - 4)
    if (on) {
      ctx.font = `500 10px ${SANS}`
      ctx.fillText((fields[catKey(cat)] ?? '').slice(0, 10), cx + cellW / 2, y + 56, cellW - 2)
    }
    ctx.textAlign = 'left'
  })
}

function drawPlateBox(ctx: CanvasRenderingContext2D, plate: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.fill()
  ctx.strokeStyle = '#1a1a1a'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#1f4e9f'
  ctx.beginPath()
  ctx.roundRect(x, y, h * 0.42, h, [10, 0, 0, 10])
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.font = `700 ${Math.round(h * 0.26)}px ${SANS}`
  ctx.fillText('UA', x + h * 0.21, y + h * 0.62)
  ctx.fillStyle = '#111111'
  ctx.font = `700 ${Math.round(h * 0.56)}px ui-monospace, Consolas, monospace`
  const canonical = normalizePlate(plate)
  const m = /^([^\d]{2})(\d{4})([^\d]{2})$/.exec(canonical)
  const text = m ? `${m[1]} ${m[2]} ${m[3]}` : canonical
  ctx.fillText(text, x + h * 0.42 + (w - h * 0.42) / 2, y + h * 0.7, w - h * 0.5)
  ctx.textAlign = 'left'
}

function regionOf(plate: string): string {
  return REGIONS[normalizePlate(plate).slice(0, 2)] ?? ''
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  doc: 'registration' | 'policy',
  input: RenderInput,
  palette: Palette,
  top: number
): void {
  const { fields, style } = input
  const { width: w } = CARD_SIZE[doc]
  const defs = FIELD_DEFS[doc].filter(def => def.key !== 'plate')
  const cols = 2
  const colW = (w - 80 - 30) / cols
  const rowH = doc === 'policy' ? 106 : 86
  const size = doc === 'policy' ? 30 : 26
  defs.forEach((def, i) => {
    const cx = 40 + (i % cols) * (colW + 30)
    const cy = top + Math.floor(i / cols) * rowH
    drawCell(ctx, { key: def.key, x: cx, y: cy, w: colW, size, lat: def.type === 'bi' }, fields, style, palette)
  })
}

function drawRegistration(ctx: CanvasRenderingContext2D, input: RenderInput, palette: Palette): void {
  const { width: w } = CARD_SIZE.registration
  drawBand(ctx, w, 'registrationTitle', input.style, palette)
  drawPlateBox(ctx, input.fields.plate ?? '', 40, 92, 400, 96)
  ctx.fillStyle = palette.muted
  ctx.font = `500 20px ${SANS}`
  ctx.fillText(regionOf(input.fields.plate ?? ''), 460, 150, 300)
  drawGrid(ctx, 'registration', input, palette, 216)
}

function drawPolicy(ctx: CanvasRenderingContext2D, input: RenderInput, palette: Palette): void {
  const { width: w } = CARD_SIZE.policy
  drawBand(ctx, w, 'policyTitle', input.style, palette)
  drawPlateBox(ctx, input.fields.plate ?? '', 40, 122, 420, 100)
  ctx.fillStyle = palette.muted
  ctx.font = `500 22px ${SANS}`
  ctx.fillText(regionOf(input.fields.plate ?? ''), 484, 182, 320)
  drawGrid(ctx, 'policy', input, palette, 262)
}

/** Glare, scuffs and edge wear, all deterministic so the preview never flickers between renders. */
function drawFinish(ctx: CanvasRenderingContext2D, w: number, h: number, style: CardStyle): void {
  if (style.finish !== 'paper' && style.gloss > 0) {
    const glare = ctx.createLinearGradient(0, 0, w, h)
    const alpha = (style.gloss / 100) * (style.finish === 'plastic' ? 0.4 : 0.15)
    glare.addColorStop(0.15, 'rgba(255, 255, 255, 0)')
    glare.addColorStop(0.35, `rgba(255, 255, 255, ${alpha})`)
    glare.addColorStop(0.5, 'rgba(255, 255, 255, 0)')
    glare.addColorStop(0.75, `rgba(255, 255, 255, ${alpha * 0.6})`)
    glare.addColorStop(0.85, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = glare
    ctx.fillRect(0, 0, w, h)
  }
  const wear = style.finish === 'worn' ? Math.max(style.wear, 40) : style.wear
  if (wear <= 0) return
  let seed = 12345
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  ctx.save()
  ctx.lineCap = 'round'
  const scratches = Math.round(wear * 0.8)
  for (let i = 0; i < scratches; i++) {
    const x = rand() * w
    const y = rand() * h
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(60, 50, 40, 0.25)'
    ctx.lineWidth = 0.5 + rand() * 1.5
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rand() - 0.5) * 160, y + (rand() - 0.5) * 40)
    ctx.stroke()
  }
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7)
  edge.addColorStop(0, 'rgba(90, 70, 40, 0)')
  edge.addColorStop(1, `rgba(90, 70, 40, ${(wear / 100) * 0.35})`)
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/**
 * The fixed watermark. It is the last thing every render draws (the preview canvas, PNG, PDF and the scan all go through
 * `renderCard`) and only its style, corner, colour and opacity (inside `WATERMARK_OPACITY`) are the user's. The big styles
 * cross the photo and the main fields; the quiet ones ('corner', 'strip') are a clearly sized, opaque-backed label that
 * can move to any corner but never shrinks below the sizes here or disappears.
 */
export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, style: CardStyle): void {
  const opacity = Math.min(WATERMARK_OPACITY.max, Math.max(WATERMARK_OPACITY.min, style.watermarkOpacity)) / 100
  const rgb = WATERMARK_RGB[style.watermarkColor]
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = `rgba(${rgb}, ${opacity})`
  if (style.watermark === 'tiled') {
    const size = Math.round(w * 0.028)
    ctx.font = `700 ${size}px ${SANS}`
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.PI / 7)
    const span = Math.hypot(w, h)
    const step = size * 3.4
    let row = 0
    for (let y = -span / 2; y < span / 2; y += step, row++) {
      for (let x = -span / 2 + (row % 2 ? size * 12 : 0); x < span / 2; x += size * 26)
        ctx.fillText(WATERMARK_TEXT, x, y)
    }
  } else if (style.watermark === 'stamp') {
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.PI / 12)
    const big = Math.round(w * 0.13)
    ctx.font = `800 ${big}px ${SANS}`
    ctx.fillText('ЗРАЗОК', 0, -big * 0.55)
    ctx.fillText('SPECIMEN', 0, big * 0.55)
    ctx.font = `700 ${Math.round(w * 0.03)}px ${SANS}`
    ctx.fillText(WATERMARK_TEXT, 0, big * 1.35, w * 0.9)
    ctx.strokeStyle = `rgba(${rgb}, ${opacity})`
    ctx.lineWidth = Math.max(4, w * 0.008)
    ctx.strokeRect(-w * 0.46, -big * 1.2, w * 0.92, big * 2.9)
  } else if (style.watermark === 'corner') {
    const bw = Math.round(w * 0.42)
    const bh = Math.round(w * 0.1)
    const margin = Math.round(w * 0.025)
    const x = style.watermarkCorner[1] === 'l' ? margin : w - margin - bw
    const y = style.watermarkCorner[0] === 't' ? margin : h - margin - bh
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
    ctx.fillRect(x, y, bw, bh)
    ctx.strokeStyle = `rgba(${rgb}, ${Math.min(1, opacity + 0.25)})`
    ctx.lineWidth = Math.max(3, w * 0.005)
    ctx.strokeRect(x, y, bw, bh)
    ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, opacity + 0.25)})`
    ctx.font = `800 ${Math.round(bh * 0.42)}px ${SANS}`
    ctx.fillText('ЗРАЗОК · SPECIMEN', x + bw / 2, y + bh * 0.34, bw * 0.92)
    ctx.font = `700 ${Math.round(bh * 0.2)}px ${SANS}`
    ctx.fillText(WATERMARK_TEXT, x + bw / 2, y + bh * 0.76, bw * 0.94)
  } else if (style.watermark === 'strip') {
    const sh = Math.round(h * 0.09)
    const y = style.watermarkCorner[0] === 't' ? 0 : h - sh
    ctx.fillStyle = `rgba(255, 255, 255, 0.78)`
    ctx.fillRect(0, y, w, sh)
    ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, opacity + 0.25)})`
    ctx.font = `800 ${Math.round(sh * 0.5)}px ${SANS}`
    ctx.fillText(WATERMARK_TEXT, w / 2, y + sh / 2, w * 0.95)
  } else {
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.atan2(h, w))
    const bandH = Math.round(h * 0.2)
    ctx.fillStyle = `rgba(${rgb}, ${opacity * 0.45})`
    ctx.fillRect(-w, -bandH / 2, w * 2, bandH)
    ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, opacity + 0.25)})`
    ctx.font = `800 ${Math.round(bandH * 0.4)}px ${SANS}`
    ctx.fillText(WATERMARK_TEXT, 0, 0, Math.hypot(w, h) * 0.95)
  }
  ctx.restore()
}

/** Draws a whole card onto `ctx` (already sized to `CARD_SIZE[doc]`), watermark last. */
export function renderCard(ctx: CanvasRenderingContext2D, input: RenderInput, photo: CardPhoto): void {
  const { width, height } = CARD_SIZE[input.doc]
  const palette = PALETTES[input.style.theme]
  ctx.save()
  ctx.clearRect(0, 0, width, height)
  drawBackground(ctx, width, height, input.style, palette)
  if (input.doc === 'licence') drawLicence(ctx, input, photo, palette)
  else if (input.doc === 'registration') drawRegistration(ctx, input, palette)
  else drawPolicy(ctx, input, palette)
  drawFinish(ctx, width, height, input.style)
  drawWatermark(ctx, width, height, input.style)
  ctx.restore()
}

/** Renders onto a fresh canvas of the right size. */
export function renderToCanvas(input: RenderInput, photo: CardPhoto, scale = 1): HTMLCanvasElement {
  const { width, height } = CARD_SIZE[input.doc]
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d canvas')
  ctx.scale(scale, scale)
  renderCard(ctx, input, photo)
  return canvas
}

import { describe, expect, it } from 'vitest'

import { hideKey, randomFields } from './helpers'
import { CARD_SIZE, labelText, renderCard, type RenderInput } from './render'
import { recorder, watermarkDrawn } from './test-canvas'
import {
  DEFAULT_STYLE,
  DOC_KINDS,
  FINISHES,
  TITLE_BAND,
  TITLE_BRAND,
  WATERMARK_CORNERS,
  WATERMARK_STYLES,
  WATERMARK_TEXT,
  type CardStyle
} from './types'

const input = (doc: (typeof DOC_KINDS)[number], style: Partial<CardStyle> = {}): RenderInput => ({
  doc,
  fields: randomFields(doc),
  style: { ...DEFAULT_STYLE, ...style }
})
describe('renderCard watermark', () => {
  it.each(DOC_KINDS.flatMap(doc => WATERMARK_STYLES.map(watermark => [doc, watermark] as const)))(
    'draws it on %s with the %s style',
    (doc, watermark) => {
      const { ctx, calls } = recorder()
      renderCard(ctx, input(doc, { watermark }), null)
      expect(watermarkDrawn(calls)).toBe(true)
    }
  )

  it.each(FINISHES)('draws it on the %s finish with no photo and every field hidden', finish => {
    const { ctx, calls } = recorder()
    const state = input('licence', { finish })
    for (const def of ['surname', 'name', 'birth', 'birthPlace', 'issued', 'expires', 'issuer', 'number', 'categories'])
      state.fields[hideKey(def)] = '1'
    renderCard(ctx, state, null)
    expect(watermarkDrawn(calls)).toBe(true)
  })

  it('is the last text on the card, above the photo and the fields', () => {
    const { ctx, calls } = recorder()
    renderCard(ctx, input('registration'), null)
    const texts = calls.filter(c => c.name === 'fillText')
    expect(texts[texts.length - 1]?.args[0]).toBe(WATERMARK_TEXT)
  })

  it('clamps the opacity into 35-70 % whatever the style asks for', () => {
    for (const [asked, expected] of [
      [0, 0.35],
      [100, 0.7]
    ] as const) {
      const rec = recorder()
      renderCard(rec.ctx, input('policy', { watermark: 'tiled', watermarkOpacity: asked }), null)
      const fill = rec.calls.length ? String((rec.ctx as unknown as Record<string, unknown>).fillStyle) : ''
      expect(fill).toContain(String(expected))
    }
  })
})

describe('quiet watermark styles', () => {
  it.each(
    WATERMARK_CORNERS.flatMap(corner => (['corner', 'strip'] as const).map(watermark => [watermark, corner] as const))
  )('%s in %s is drawn inside the card, with the full text last', (watermark, watermarkCorner) => {
    const { ctx, calls } = recorder()
    renderCard(ctx, input('licence', { watermark, watermarkCorner }), null)
    const texts = calls.filter(c => c.name === 'fillText')
    expect(texts[texts.length - 1]?.args[0]).toBe(WATERMARK_TEXT)
    const { width, height } = CARD_SIZE.licence
    const text = texts[texts.length - 1]
    expect(Number(text?.args[1])).toBeGreaterThan(0)
    expect(Number(text?.args[1])).toBeLessThan(width)
    expect(Number(text?.args[2])).toBeGreaterThan(0)
    expect(Number(text?.args[2])).toBeLessThan(height)
  })
})

describe('title band', () => {
  const bandText = (funTitle: boolean): unknown[] => {
    const { ctx, calls } = recorder()
    renderCard(ctx, input('licence', { funTitle }), null)
    return calls.filter(c => c.name === 'fillText').map(c => c.args[0])
  }

  it('says carsua FUN CARD by default', () => {
    expect(bandText(true)).toContain(TITLE_BAND)
  })

  it('keeps only the carsua brand when FUN CARD is hidden, the watermark still drawn', () => {
    const texts = bandText(false)
    expect(texts).toContain(TITLE_BRAND)
    expect(texts).not.toContain(TITLE_BAND)
    expect(texts).toContain(WATERMARK_TEXT)
  })
})

describe('card layout', () => {
  it('uses ID-1 proportions for the licence and техпаспорт', () => {
    expect(CARD_SIZE.licence.width / CARD_SIZE.licence.height).toBeCloseTo(85.6 / 54, 1)
    expect(CARD_SIZE.registration).toEqual(CARD_SIZE.licence)
  })

  it('prints the carsua band and never a state emblem or machine-readable code', () => {
    const { ctx, calls } = recorder()
    renderCard(ctx, input('licence'), null)
    const text = calls.filter(c => c.name === 'fillText').map(c => String(c.args[0]))
    expect(text).toContain('carsua FUN CARD')
    expect(text.join(' ')).not.toMatch(/УКРАЇНА|МВС|ГСЦ|МТСБУ/)
  })

  it('sets labels in the chosen languages', () => {
    expect(labelText('surname', 'ua')).toBe('Прізвище')
    expect(labelText('surname', 'ua-en')).toBe('Прізвище / Surname')
    expect(labelText('surname', 'ua-en-fr')).toBe('Прізвище / Surname / Nom')
    expect(labelText('plate', 'ua-en-fr')).toBe('Номерний знак / Plate')
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exportCard, exportFileName, EXPORT_KINDS } from './export'
import { randomFields } from './helpers'
import type { RenderInput } from './render'
import { stubCanvas, watermarkDrawn, type Call } from './test-canvas'
import { DEFAULT_STYLE, DOC_KINDS, NOVELTY_NOTE, WATERMARK_STYLES } from './types'

const pdf = vi.hoisted(() => ({ images: [] as unknown[][], texts: [] as unknown[][] }))
vi.mock(
  import('jspdf'),
  () =>
    ({
      jsPDF: class {
        internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
        setProperties = vi.fn()
        setFont = vi.fn()
        setFontSize = vi.fn()
        setTextColor = vi.fn()
        addImage = (...args: unknown[]): void => void pdf.images.push(args)
        text = (...args: unknown[]): void => void pdf.texts.push(args)
        output = (): Blob => new Blob(['%PDF'], { type: 'application/pdf' })
      }
    }) as never
)

const input = (doc: RenderInput['doc'], watermark: RenderInput['style']['watermark']): RenderInput => ({
  doc,
  fields: randomFields(doc),
  style: { ...DEFAULT_STYLE, watermark }
})

let calls: Call[]
beforeEach(() => {
  pdf.images.length = 0
  pdf.texts.length = 0
  ;({ calls } = stubCanvas())
})
afterEach(() => vi.restoreAllMocks())

describe('export paths always burn the watermark in', () => {
  const cases = EXPORT_KINDS.flatMap(kind =>
    DOC_KINDS.flatMap(doc => WATERMARK_STYLES.map(watermark => [kind, doc, watermark] as const))
  )

  it.each(cases)('%s of %s with the %s style', async (kind, doc, watermark) => {
    const blob = await exportCard(kind, input(doc, watermark), null)
    expect(blob.size).toBeGreaterThan(0)
    expect(watermarkDrawn(calls)).toBe(true)
  })

  it('draws the watermark before the scan places the card on the desk', async () => {
    await exportCard('scan', input('licence', 'stamp'), null)
    const mark = calls.findIndex(c => c.name === 'fillText' && String(c.args[0]).includes('carsua.app'))
    const place = calls.findIndex(c => c.name === 'drawImage')
    expect(mark).toBeGreaterThanOrEqual(0)
    expect(place).toBeGreaterThan(mark)
  })
})

describe('PDF', () => {
  it('is one page with the watermarked card and the novelty footer', async () => {
    const blob = await exportCard('pdf', input('policy', 'tiled'), null)
    expect(blob.type).toBe('application/pdf')
    expect(pdf.images).toHaveLength(1)
    expect(pdf.images[0]?.[0]).toBe('data:image/png;base64,AAAA')
    expect(String(pdf.texts[0]?.[0])).toContain(NOVELTY_NOTE)
  })
})

describe('file names', () => {
  it('tells the three exports apart', () => {
    expect(exportFileName('png', 'licence')).toBe('carsua-fun-licence.png')
    expect(exportFileName('pdf', 'policy')).toBe('carsua-fun-policy.pdf')
    expect(exportFileName('scan', 'registration')).toBe('carsua-fun-registration-scan.png')
  })
})

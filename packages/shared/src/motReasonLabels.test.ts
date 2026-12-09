import { describe, expect, it } from 'vitest'

import { GENERATED_LABELS } from './motReasonLabels.generated.js'
import { hasHandWrittenMotReasonLabel, motReasonLabel } from './motReasonLabels.js'

const HAND_CODE = 'exhaust/emissions-not-tested/not-tested'
const entries = Object.entries(GENERATED_LABELS)

/** Broken output: empty, runaway length, or the same three-word run three times. */
function degenerate(source: string, out: string): boolean {
  if (!out.trim() || out.length > source.length * 3 + 40) return true
  const words = out.toLowerCase().split(/\s+/)
  const seen = new Map<string, number>()
  for (let i = 0; i + 3 <= words.length; i++) {
    const gram = words.slice(i, i + 3).join(' ')
    const n = (seen.get(gram) ?? 0) + 1
    if (n >= 3) return true
    seen.set(gram, n)
  }
  return false
}

describe('motReasonLabel', () => {
  it('resolves a hand-written label in all three languages', () => {
    expect(motReasonLabel(HAND_CODE, 'en')).toBe('Emissions not tested')
    expect(motReasonLabel(HAND_CODE, 'ua')).toBe('Викиди не перевірялись')
    expect(motReasonLabel(HAND_CODE, 'ru')).toBe('Выбросы не проверялись')
  })

  it('resolves a generated label', () => {
    const [code, [en, ua, ru]] = entries[0]!
    expect(motReasonLabel(code, 'en')).toBe(en)
    expect(motReasonLabel(code, 'ua')).toBe(ua)
    expect(motReasonLabel(code, 'ru')).toBe(ru)
  })

  it('returns null for an unknown code', () => {
    expect(motReasonLabel('x/y/z', 'ua')).toBeNull()
  })

  it('never lets a generated label shadow a hand-written one', () => {
    expect(entries.filter(([code]) => hasHandWrittenMotReasonLabel(code))).toEqual([])
  })
})

describe('generated MOT reason labels', () => {
  it('has entries', () => {
    expect(entries.length).toBeGreaterThan(200)
  })

  it.each(entries)('%s: all 3 languages, no degenerate output', (_code, row) => {
    const [en, ua, ru] = row
    expect(row).toHaveLength(3)
    for (const text of [en, ua, ru]) {
      expect(text.trim()).not.toBe('')
      expect(text).not.toMatch(/—|\.$/) // UI text: "-" not an em dash, no trailing period
      expect(degenerate(en, text)).toBe(false)
    }
    expect(ua).toMatch(/\p{Script=Cyrillic}/u)
    expect(ru).toMatch(/\p{Script=Cyrillic}/u)
    expect(ru).not.toMatch(/[іїєґ]/i) // Ukrainian-only letters in the Russian text
    expect(ua).not.toMatch(/[ыэёъ]/i) // Russian-only letters in the Ukrainian text
  })
})

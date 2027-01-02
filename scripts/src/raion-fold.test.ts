import { describe, expect, it } from 'vitest'

import { foldRaionFacet, MIN_CELL } from './raion-fold.js'

const row = (raion: string, key: string, value: string, n: number) => ({
  oblast: 'Львівська',
  raion,
  key,
  value,
  n
})

describe('foldRaionFacet', () => {
  it('adds spellings up before applying the cell floor, and labels with the commonest one', () => {
    const out = foldRaionFacet(
      'model',
      [row('Львівський', 'vw golf', 'VW GOLF', 7), row('Львівський', 'vw golf', 'Vw Golf', 6)],
      5
    )
    expect(out).toEqual([{ facet: 'model', oblast: 'Львівська', raion: 'Львівський', value: 'VW GOLF', n: 13 }])
  })

  it('drops cells under the floor and keeps raions apart', () => {
    const out = foldRaionFacet(
      'fuel',
      [row('Львівський', 'petrol', 'petrol', MIN_CELL), row('Стрийський', 'petrol', 'petrol', MIN_CELL - 1)],
      5
    )
    expect(out.map(r => r.raion)).toEqual(['Львівський'])
  })

  it('keeps only the biggest entries per raion', () => {
    const out = foldRaionFacet('model', [row('Стрийський', 'a', 'A', 20), row('Стрийський', 'b', 'B', 30)], 1)
    expect(out.map(r => r.value)).toEqual(['B'])
  })
})

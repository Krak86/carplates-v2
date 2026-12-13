import { describe, expect, it } from 'vitest'

import { foldTheft } from './theft-fold.js'

describe('foldTheft', () => {
  const fleet = new Map([
    ['toyota/camry\t', 1000],
    ['toyota/camry\tКиїв', 400],
    ['\t', 5000],
    ['\tКиїв', 2000]
  ])

  it('counts per model, region and overall', () => {
    const rows = foldTheft(
      [
        { slugs: 'toyota/camry', region: 'Київ', wanted: true },
        { slugs: 'toyota/camry', region: 'Київ', wanted: false },
        { slugs: 'toyota/camry', region: null, wanted: true }
      ],
      fleet
    )
    const get = (m: string, r: string) => rows.find(x => `${x.makeSlug}/${x.modelSlug}` === m && x.region === r)
    expect(get('toyota/camry', '')).toMatchObject({ cases: 3, wanted: 2, fleet: 1000 })
    expect(get('toyota/camry', 'Київ')).toMatchObject({ cases: 2, wanted: 1, fleet: 400 })
    expect(get('/', '')).toMatchObject({ makeSlug: '', modelSlug: '', cases: 3, fleet: 5000 })
    expect(get('/', 'Київ')).toMatchObject({ cases: 2, fleet: 2000 })
  })

  it('returns nothing without cases', () => {
    expect(foldTheft([], fleet)).toEqual([])
  })
})

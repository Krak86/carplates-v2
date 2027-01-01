import { describe, expect, it } from 'vitest'
import { GUIDE_FEED } from '@carplates/shared/guides'

import { ARTICLES } from '@/routes/read/articles'

describe('GUIDE_FEED', () => {
  it('lists exactly the guides of the hub, so the Atom feed misses none', () => {
    expect(Object.keys(GUIDE_FEED).sort()).toEqual(ARTICLES.map(a => a.path).sort())
  })
})

import { describe, expect, it } from 'vitest'

import { decodeShare, encodeShare, MAX_SHARE_LENGTH, shareUrl } from './share'
import { DEFAULT_STYLE } from './types'

describe('share link', () => {
  it('round-trips style, Cyrillic text and the avatar id; empty fields are dropped', () => {
    const card = {
      style: { ...DEFAULT_STYLE, theme: 'green' as const, grayscale: true },
      fields: { surname: 'ШЕВЧЕНКО', surnameLat: 'SHEVCHENKO', note: '' },
      avatar: 'avatar-03.webp'
    }
    expect(decodeShare(encodeShare(card))).toEqual({
      ...card,
      fields: { surname: 'ШЕВЧЕНКО', surnameLat: 'SHEVCHENKO' }
    })
  })

  it('keeps no avatar for an uploaded photo', () => {
    expect(decodeShare(encodeShare({ style: DEFAULT_STYLE, fields: {}, avatar: null }))?.avatar).toBeNull()
  })

  it('rejects junk, oversize and a bad avatar id', () => {
    expect(decodeShare(undefined)).toBeNull()
    expect(decodeShare('not-base64!!')).toBeNull()
    expect(decodeShare('x'.repeat(MAX_SHARE_LENGTH + 1))).toBeNull()
    const bad = encodeShare({ style: DEFAULT_STYLE, fields: {}, avatar: '../x/y' })
    expect(decodeShare(bad)?.avatar).toBeNull()
  })

  it('builds a /fun-cards url for the document', () => {
    const url = shareUrl('https://carsua.app', 'policy', { style: DEFAULT_STYLE, fields: {}, avatar: null })
    expect(url.startsWith('https://carsua.app/fun-cards?doc=policy&c=')).toBe(true)
  })
})

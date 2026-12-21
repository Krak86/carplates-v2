import { UPLOAD_LIMITS } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import { ApiError } from '@/lib/api'
import { shrinkImage } from '@/lib/image'

// jsdom has no Worker / createImageBitmap, so shrinkImage hands the original file back: exactly the "undecodable" path the check is for.
const file = (bytes: number): File => new File([new Uint8Array(bytes)], 'p.jpg', { type: 'image/jpeg' })
const range = { minBytes: 10, maxBytes: 100 }

describe('shrinkImage with a size range', () => {
  it('returns a file inside the range untouched', async () => {
    const small = file(50)
    expect(await shrinkImage(small, range)).toBe(small)
  })

  it('rejects like the server would: 413 above the maximum, 400 below the minimum', async () => {
    await expect(shrinkImage(file(101), range)).rejects.toMatchObject({ status: 413 })
    await expect(shrinkImage(file(9), range)).rejects.toBeInstanceOf(ApiError)
    await expect(shrinkImage(file(9), range)).rejects.toMatchObject({ status: 400 })
  })

  it('checks nothing without a range', async () => {
    expect((await shrinkImage(file(UPLOAD_LIMITS.recognizePhoto.maxBytes + 1))).size).toBeGreaterThan(0)
  })
})

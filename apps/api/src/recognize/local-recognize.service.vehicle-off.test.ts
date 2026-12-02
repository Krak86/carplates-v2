import type { PlateCandidate } from '@carplates/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LocalRecognizeService } from './local-recognize.service.js'
import type { RegistryRankService } from './registry-rank.service.js'

// `loadEnv()` is cached per process, so the flag-off case lives in its own file (the main test file turns it on).
vi.stubEnv('ALPR_LOCAL_URL', 'http://localhost:8088')

const passThroughRank = { rank: async (c: PlateCandidate[]) => c } as unknown as RegistryRankService
const image = { buffer: Buffer.from('fake-image-bytes'), mimetype: 'image/jpeg' }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

describe('LocalRecognizeService with PHOTO_VEHICLE_CHECK unset', () => {
  it('never sends vehicles, even when the ALPR returns them', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              plate: 'BH01791C',
              score: 0.92,
              box: { x: 0.4, y: 0.6, w: 0.1, h: 0.05 },
              vehicle: { cls: 'car', clsScore: 0.9, rgb: [200, 10, 10], colorScore: 0.5 }
            }
          ]
        })
      )
    )
    const result = await new LocalRecognizeService(passThroughRank).recognize(image)
    expect(result.candidates).toHaveLength(1)
    expect(result).not.toHaveProperty('vehicles')
  })
})

import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CatalogService } from '../catalog/catalog.service.js'

vi.stubEnv('ALPR_LOCAL_URL', 'http://localhost:8088')
vi.stubEnv('PHOTO_MODEL_GUESS', '1')

const { ModelGuessService } = await import('./model-guess.service.js')

const image = { buffer: Buffer.from('fake-image-bytes'), mimetype: 'image/jpeg' }
const box = { x: 0.1, y: 0.2, w: 0.5, h: 0.4 }
const pages: Record<string, { makeName: string; modelName: string }> = {
  'dodge/challenger': { makeName: 'Dodge', modelName: 'Challenger' },
  'dodge/charger': { makeName: 'Dodge', modelName: 'Charger' }
}
const catalog = {
  get: async (make: string, model: string) => pages[`${make}/${model}`] ?? null
} as unknown as CatalogService

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

describe('ModelGuessService', () => {
  it('joins keys to catalog names, keeps a strong top guess and thins alternatives', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              box,
              kind: 'car',
              guesses: [
                { key: 'dodge/challenger', score: 0.9 },
                { key: 'dodge/charger', score: 0.05 }
              ]
            },
            { box, kind: 'car', guesses: [{ key: 'dodge/charger', score: 0.2 }] }
          ]
        })
      )
    )
    const out = await new ModelGuessService(catalog).recognize(image)
    expect(out.cars).toHaveLength(1)
    expect(out.cars[0]?.guesses).toEqual([
      { make: 'dodge', model: 'challenger', makeName: 'Dodge', modelName: 'Challenger', score: 0.9 }
    ])
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toBe('http://localhost:8088/recognize/model')
  })

  it('skips keys without a catalog page', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ results: [{ box, guesses: [{ key: 'zaz/nope', score: 0.9 }] }] }))
    )
    expect((await new ModelGuessService(catalog).recognize(image)).cars).toEqual([])
  })

  it('maps an upstream failure to 502 and an unsupported file to 400', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('x', { status: 500 }))
    await expect(new ModelGuessService(catalog).recognize(image)).rejects.toThrow('Car model guess request failed')
    await expect(
      new ModelGuessService(catalog).recognize({ buffer: Buffer.from('x'), mimetype: 'text/plain' })
    ).rejects.toBeInstanceOf(BadRequestException)
  })
})

describe('ModelGuessService when off', () => {
  it('answers 503', async () => {
    vi.resetModules()
    vi.stubEnv('PHOTO_MODEL_GUESS', '')
    const { ModelGuessService: Off } = await import('./model-guess.service.js')
    await expect(new Off(catalog).recognize(image)).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})

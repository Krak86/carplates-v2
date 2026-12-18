import { BadGatewayException, BadRequestException, NotFoundException } from '@nestjs/common'
import type { PlateCandidate } from '@carplates/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LocalRecognizeService } from './local-recognize.service.js'
import type { RegistryRankService } from './registry-rank.service.js'

const passThroughRank = { rank: async (c: PlateCandidate[]) => c } as unknown as RegistryRankService

vi.stubEnv('ALPR_LOCAL_URL', 'http://localhost:8088')
vi.stubEnv('PHOTO_VEHICLE_CHECK', '1')

const image = { buffer: Buffer.from('fake-image-bytes'), mimetype: 'image/jpeg' }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

describe('LocalRecognizeService', () => {
  it('normalizes and repairs the top result, posting to the configured ALPR container', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(jsonResponse({ results: [{ plate: 'BH01791C', score: 0.92 }] }))

    const service = new LocalRecognizeService(passThroughRank)
    const result = await service.recognize(image)

    expect(result).toEqual({ candidates: [{ plate: 'ВН0179ІС', raw: 'BH01791C', score: 0.92 }] })
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(String(url)).toBe('http://localhost:8088/recognize')
    const form = init?.body as FormData
    expect(form.get('image')).toBeInstanceOf(Blob)
  })

  it('returns the car read around each plate, matched by the plate box', async () => {
    const plateBox = { x: 0.4, y: 0.6, w: 0.1, h: 0.05 }
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        results: [
          {
            plate: 'BH01791C',
            score: 0.92,
            box: plateBox,
            vehicle: { cls: 'car', clsScore: 0.9, rgb: [200, 10, 10], colorScore: 0.5 }
          },
          // an alternative read shares the primary's box: one vehicle, not two
          { plate: 'BH01781C', score: 0.91, box: plateBox, vehicle: { cls: 'car', clsScore: 0.9 } }
        ]
      })
    )

    const result = await new LocalRecognizeService(passThroughRank).recognize(image)

    expect(result.vehicles).toEqual([{ plateBox, cls: 'car', clsScore: 0.9, rgb: [200, 10, 10], colorScore: 0.5 }])
  })

  it('leaves vehicles out when the ALPR sent none', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ results: [{ plate: 'BH01791C', score: 0.92 }] }))
    const result = await new LocalRecognizeService(passThroughRank).recognize(image)
    expect(result).not.toHaveProperty('vehicles')
  })

  it('drops a malformed vehicle without failing the recognition', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        results: [
          {
            plate: 'BH01791C',
            score: 0.92,
            box: { x: 0.4, y: 0.6, w: 0.1, h: 0.05 },
            vehicle: { cls: 'boat', rgb: [999, 0, 0] }
          }
        ]
      })
    )
    const result = await new LocalRecognizeService(passThroughRank).recognize(image)
    expect(result.candidates).toHaveLength(1)
    expect(result).not.toHaveProperty('vehicles')
  })

  it('sends no vehicles for a shared photo (documentFallback false)', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        results: [
          {
            plate: 'BH01791C',
            score: 0.92,
            box: { x: 0.4, y: 0.6, w: 0.1, h: 0.05 },
            vehicle: { cls: 'car', clsScore: 0.9 }
          }
        ]
      })
    )
    const result = await new LocalRecognizeService(passThroughRank).recognize(image, { documentFallback: false })
    expect(result).not.toHaveProperty('vehicles')
  })

  it('throws NotFoundException when the container returns no results', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ results: [] }))
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize(image)).rejects.toBeInstanceOf(NotFoundException)
  })

  it('falls back to document text OCR (registration certificate) when no plate is detected', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValueOnce(jsonResponse({ results: [] })).mockResolvedValueOnce(
      jsonResponse({
        lines: [
          { text: 'СВІДОЦТВО ПРО РЕЄСТРАЦІЮ', score: 0.9 },
          { text: 'BC4447AT', score: 0.95, box: { x: 0.4, y: 0.3, w: 0.2, h: 0.03 } },
          { text: '06.03.2007', score: 0.9 }
        ]
      })
    )

    const result = await new LocalRecognizeService(passThroughRank).recognize(image)

    expect(result.candidates.map(c => c.plate)).toEqual(['ВС4447АТ'])
    expect(result.source).toBe('document')
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://localhost:8088/recognize/vin')
  })

  it('skips the document fallback when asked (shared photos must show a plate, not a certificate)', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue(jsonResponse({ results: [] }))

    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize(image, { documentFallback: false })).rejects.toBeInstanceOf(NotFoundException)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://localhost:8088/recognize')
  })

  it('throws BadGatewayException on a non-ok upstream response', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({}, 500))
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize(image)).rejects.toBeInstanceOf(BadGatewayException)
  })

  it('throws BadGatewayException when the container answers with a payload of the wrong shape', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ results: [{ plate: 'BH01791C', score: 'high' }] }))
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize(image)).rejects.toBeInstanceOf(BadGatewayException)
  })

  it('treats a malformed document OCR payload as no plate found', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ results: [] }))
      .mockResolvedValueOnce(jsonResponse({ lines: [{ text: 'BC4447AT' }] }))
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize(image)).rejects.toBeInstanceOf(NotFoundException)
  })

  it('throws BadGatewayException when the fetch itself rejects (container not running)', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:8088'))
    const service = new LocalRecognizeService(passThroughRank)
    const err = await service.recognize(image).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BadGatewayException)
    // the upstream error (host, port) stays in the server log, never in the response
    expect((err as BadGatewayException).message).not.toContain('10.0.0.5')
  })

  it('rejects an unsupported mimetype before calling upstream', async () => {
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize({ ...image, mimetype: 'image/heic' })).rejects.toBeInstanceOf(BadRequestException)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects an empty buffer before calling upstream', async () => {
    const service = new LocalRecognizeService(passThroughRank)
    await expect(service.recognize({ ...image, buffer: Buffer.alloc(0) })).rejects.toBeInstanceOf(BadRequestException)
    expect(fetch).not.toHaveBeenCalled()
  })
})

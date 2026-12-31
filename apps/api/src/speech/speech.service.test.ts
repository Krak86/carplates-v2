import {
  BadGatewayException,
  BadRequestException,
  PayloadTooLargeException,
  ServiceUnavailableException
} from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SpeechService } from './speech.service.js'

const WAV = Buffer.from('RIFF....WAVE')
const answer = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))

vi.stubEnv('ASR_LOCAL_URL', 'http://asr:8089')
const service = (): SpeechService => new SpeechService()

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SpeechService', () => {
  it('sends Ukrainian as uk and returns the text', async () => {
    const fetchMock = answer(200, { text: 'шкода' })
    vi.stubGlobal('fetch', fetchMock)
    await expect(service().transcribe(WAV, 'ua')).resolves.toEqual({ text: 'шкода' })
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://asr:8089/transcribe?lang=uk')
  })

  it('adds the dictated plate as the query', async () => {
    const text = 'а а дванадцять тридцять чотири бе бе'
    vi.stubGlobal('fetch', answer(200, { text }))
    await expect(service().transcribe(WAV, 'ua')).resolves.toEqual({ text, query: 'АА1234ВВ' })
  })

  it('leaves the query out when the text is already the plate', async () => {
    vi.stubGlobal('fetch', answer(200, { text: 'АА1234ВВ' }))
    await expect(service().transcribe(WAV, 'ua')).resolves.toEqual({ text: 'АА1234ВВ' })
  })

  it.each([
    [400, BadRequestException],
    [413, PayloadTooLargeException],
    [503, ServiceUnavailableException],
    [500, BadGatewayException]
  ])('maps an upstream %i', async (status, type) => {
    vi.stubGlobal('fetch', answer(status, { error: 'x' }))
    await expect(service().transcribe(WAV, 'ru')).rejects.toBeInstanceOf(type)
  })

  it('answers 502 when the service is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new TypeError('fetch failed')
      })
    )
    await expect(service().transcribe(WAV, 'en')).rejects.toBeInstanceOf(BadGatewayException)
  })
})

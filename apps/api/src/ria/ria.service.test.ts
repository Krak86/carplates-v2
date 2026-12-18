import { BadGatewayException, NotFoundException } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RiaService } from './ria.service.js'

vi.stubEnv('RIA_CHECK_ENABLED', 'true')

const stub = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))

afterEach(() => vi.unstubAllGlobals())

describe('RiaService upstream mapping', () => {
  it.each([404, 400, 204])('treats an upstream %i as "no record" (404 for the caller)', async status => {
    stub(async () => new Response(status === 204 ? null : '{}', { status }))
    await expect(new RiaService().check('AA1234BC')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('answers 502 for other statuses, an unreachable host and an unexpected shape', async () => {
    stub(async () => new Response('{}', { status: 500 }))
    await expect(new RiaService().check('AA1234BC')).rejects.toThrow('RIA check answered 500')
    stub(async () => Promise.reject(new TypeError('fetch failed')))
    await expect(new RiaService().check('AA1234BC')).rejects.toThrow('RIA check unreachable')
    stub(async () => new Response('<html>'))
    const err = await new RiaService().check('AA1234BC').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BadGatewayException)
    expect((err as Error).message).toBe('RIA check returned an unexpected shape')
  })
})

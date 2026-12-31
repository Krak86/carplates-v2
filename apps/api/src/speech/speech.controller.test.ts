import multipart from '@fastify/multipart'
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { API_MULTIPART_MAX_BYTES, UPLOAD_LIMITS } from '@carplates/shared'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { SpeechModule } from './speech.module.js'

/** The route over real HTTP handling: multipart, the `lang` pipe and the headers. The speech service is a stub. */
describe('/api/speech', () => {
  let app: NestFastifyApplication
  const boundary = 'x'
  const clip = Buffer.alloc(UPLOAD_LIMITS.speechAudio.minBytes)
  clip.write('RIFF....WAVE', 'latin1')
  const post = (lang: string) =>
    app.inject({
      method: 'POST',
      url: `/api/speech/transcribe?lang=${lang}`,
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(`--${boundary}\r\ncontent-disposition: form-data; name="audio"; filename="a.wav"\r\n\r\n`),
        clip,
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ])
    })

  beforeAll(async () => {
    vi.stubEnv('ASR_LOCAL_URL', 'http://asr:8089')
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ text: 'hello' })))
    )
    const moduleRef = await Test.createTestingModule({ imports: [SpeechModule] }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
    await app.register(multipart, { limits: { fileSize: API_MULTIPART_MAX_BYTES, files: 1, fields: 4 } })
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app.close()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('reports voice input as enabled', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/speech/status' })
    expect(res.json()).toEqual({ enabled: true })
  })

  it('transcribes a clip, uncached', async () => {
    const res = await post('ua')
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.json()).toEqual({ text: 'hello' })
  })

  it('rejects an unknown language', async () => {
    expect((await post('de')).statusCode).toBe(400)
  })
})

import { NotFoundException } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { ThrottlerModule } from '@nestjs/throttler'
import { Test } from '@nestjs/testing'
import multipart from '@fastify/multipart'
import { API_MULTIPART_MAX_BYTES, UPLOAD_LIMITS, parsePhotoStreamLine } from '@carplates/shared'
import type { PhotoServerStep, PhotoStreamEvent } from '@carplates/shared'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { CloudRecognizeService } from './cloud-recognize.service.js'
import { LocalRecognizeService } from './local-recognize.service.js'
import { ModelGuessService } from './model-guess.service.js'
import { RecognizeController } from './recognize.controller.js'
import { VinRecognizeService } from './vin-recognize.service.js'

/** A JPEG header padded to `size` bytes (the upload must clear the 1 KiB floor). */
const jpegOfSize = (size: number): Buffer =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4)])
const BOUNDARY = 'testboundary'
const multipartBody = (file: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from(
      `--${BOUNDARY}\r\nContent-Disposition: form-data; name="image"; filename="p.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`
    ),
    file,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  ])
const body = multipartBody(jpegOfSize(UPLOAD_LIMITS.recognizePhoto.minBytes))

const RESULT = { candidates: [{ plate: 'АА1234ВВ', raw: 'AA1234BB', score: 0.9 }] }

type Options = { onStep?: (step: PhotoServerStep) => void }
const local = {
  recognize: vi.fn(async (_image: unknown, options: Options = {}) => {
    options.onStep?.('detect')
    await new Promise(resolve => setTimeout(resolve, 5))
    options.onStep?.('registry')
    return RESULT
  })
}
const modelGuess = {
  recognize: vi.fn(async (_image: unknown, options: Options = {}) => {
    options.onStep?.('cars')
    options.onStep?.('compare')
    return { cars: [] }
  })
}

describe('RecognizeController progress stream', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 600 }] })],
      controllers: [RecognizeController],
      providers: [
        { provide: LocalRecognizeService, useValue: local },
        { provide: ModelGuessService, useValue: modelGuess },
        { provide: CloudRecognizeService, useValue: {} },
        { provide: VinRecognizeService, useValue: {} }
      ]
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
    await app.register(multipart as never, { limits: { fileSize: API_MULTIPART_MAX_BYTES, files: 1, fields: 4 } })
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app.close()
  })

  const post = (url: string, payload: Buffer = body) =>
    app.inject({
      method: 'POST',
      url,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` },
      payload
    })
  const events = (text: string): PhotoStreamEvent[] =>
    text.split('\n').flatMap(line => parsePhotoStreamLine(line) ?? [])

  it('streams the plate steps in order and ends with the result', async () => {
    const res = await post('/api/recognize/plate/local?progress=1')
    expect(res.statusCode).toBe(201)
    expect(res.headers['content-type']).toContain('application/x-ndjson')
    expect(events(res.body)).toEqual([
      { type: 'step', step: 'detect' },
      { type: 'step', step: 'registry' },
      { type: 'result', data: RESULT }
    ])
  })

  it('answers plain JSON without ?progress=1', async () => {
    const res = await post('/api/recognize/plate/local')
    expect(res.headers['content-type']).toContain('application/json')
    expect(res.json()).toEqual(RESULT)
    expect(local.recognize).toHaveBeenLastCalledWith(expect.anything())
  })

  it('reports a failure as an in-band error event with the HTTP status it would have had', async () => {
    local.recognize.mockImplementationOnce(async (_image, options: Options = {}) => {
      options.onStep?.('detect')
      throw new NotFoundException('No plate found in the image')
    })
    const res = await post('/api/recognize/plate/local?progress=1')
    expect(res.statusCode).toBe(201)
    expect(events(res.body)).toEqual([
      { type: 'step', step: 'detect' },
      { type: 'error', status: 404, message: 'No plate found in the image' }
    ])
  })

  it('streams the model steps too', async () => {
    const res = await post('/api/recognize/model?progress=1')
    expect(events(res.body)).toEqual([
      { type: 'step', step: 'cars' },
      { type: 'step', step: 'compare' },
      { type: 'result', data: { cars: [] } }
    ])
  })

  it('answers 400 below the minimum size and 413 above the maximum, before any recognizer runs', async () => {
    const calls = local.recognize.mock.calls.length
    const tiny = await post(
      '/api/recognize/plate/local',
      multipartBody(jpegOfSize(UPLOAD_LIMITS.recognizePhoto.minBytes - 1))
    )
    expect(tiny.statusCode).toBe(400)
    const huge = await post(
      '/api/recognize/plate/local',
      multipartBody(jpegOfSize(UPLOAD_LIMITS.recognizePhoto.maxBytes + 1))
    )
    expect(huge.statusCode).toBe(413)
    expect(local.recognize.mock.calls.length).toBe(calls)
  })

  it('rejects a bad upload with a normal 400 before any stream starts', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/recognize/plate/local?progress=1',
      headers: { 'content-type': 'text/plain' },
      payload: 'x'
    })
    expect(res.statusCode).toBeGreaterThanOrEqual(400)
    expect(res.headers['content-type']).toContain('application/json')
  })
})

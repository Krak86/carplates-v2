import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PhotoServerStep } from '@carplates/shared'

import { ApiError, recognizeModel, recognizePlate } from './api'

/** A scripted XMLHttpRequest: `chunks` arrive one `onprogress` at a time, then `onload`. */
class FakeXhr {
  static last: FakeXhr | undefined
  static script: { status: number; type: string; chunks: string[] } = {
    status: 200,
    type: 'application/x-ndjson',
    chunks: []
  }
  upload: { onprogress?: unknown; onload?: () => void } = {}
  status = 0
  statusText = ''
  responseText = ''
  responseType = ''
  url = ''
  onprogress?: () => void
  onload?: () => void
  onerror?: () => void
  onabort?: () => void
  open(_method: string, url: string): void {
    this.url = url
    FakeXhr.last = this
  }
  setRequestHeader(): void {}
  getResponseHeader(): string {
    return FakeXhr.script.type
  }
  abort(): void {}
  send(): void {
    this.upload.onload?.()
    this.status = FakeXhr.script.status
    for (const chunk of FakeXhr.script.chunks) {
      this.responseText += chunk
      this.onprogress?.()
    }
    this.onload?.()
  }
}

const line = (event: object): string => `${JSON.stringify(event)}\n`
const file = new File(['x'], 'p.jpg', { type: 'image/jpeg' })

afterEach(() => vi.unstubAllGlobals())

describe('recognizePlate with streamed progress', () => {
  it('feeds each step as it arrives (even split mid-line) and resolves the result', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    const result = line({ type: 'result', data: { candidates: [{ plate: 'АА1234ВВ', raw: 'AA1234BB', score: 0.9 }] } })
    FakeXhr.script = {
      status: 200,
      type: 'application/x-ndjson',
      chunks: [
        line({ type: 'step', step: 'detect' }),
        line({ type: 'step', step: 'registry' }).slice(0, 12),
        line({ type: 'step', step: 'registry' }).slice(12),
        result
      ]
    }
    const steps: PhotoServerStep[] = []
    const res = await recognizePlate(file, undefined, undefined, s => steps.push(s))
    expect(FakeXhr.last?.url).toContain('/api/recognize/plate/local?progress=1')
    expect(steps).toEqual(['detect', 'registry'])
    expect(res.candidates[0]?.plate).toBe('АА1234ВВ')
  })

  it('turns an in-band error line into the ApiError the plain call would have thrown', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    FakeXhr.script = {
      status: 200,
      type: 'application/x-ndjson',
      chunks: [
        line({ type: 'step', step: 'detect' }),
        line({ type: 'error', status: 404, message: 'No plate found in the image' })
      ]
    }
    await expect(recognizePlate(file, undefined, undefined, () => undefined)).rejects.toMatchObject({
      status: 404,
      message: 'No plate found in the image'
    })
  })

  it('fails when the stream ends without a result', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    FakeXhr.script = { status: 200, type: 'application/x-ndjson', chunks: [line({ type: 'step', step: 'cars' })] }
    await expect(recognizeModel(file, undefined, undefined, () => undefined)).rejects.toBeInstanceOf(TypeError)
  })

  it('reads a plain JSON answer (server without progress) and keeps HTTP errors as before', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    FakeXhr.script = { status: 200, type: 'application/json', chunks: [JSON.stringify({ cars: [] })] }
    expect(await recognizeModel(file, undefined, undefined, () => undefined)).toEqual({ cars: [] })
    FakeXhr.script = { status: 429, type: 'application/json', chunks: [JSON.stringify({ message: 'slow down' })] }
    await expect(recognizeModel(file, undefined, undefined, () => undefined)).rejects.toBeInstanceOf(ApiError)
  })
})

import { describe, expect, it } from 'vitest'

import { drainNdjson, encodePhotoStreamEvent, parsePhotoStreamLine } from './photoStream.js'

describe('parsePhotoStreamLine', () => {
  it('round-trips every event kind', () => {
    for (const event of [
      { type: 'step', step: 'detect' },
      { type: 'result', data: { candidates: [] } },
      { type: 'error', status: 404, message: 'No plate found in the image' }
    ] as const) {
      expect(parsePhotoStreamLine(encodePhotoStreamEvent(event).trimEnd())).toEqual(event)
    }
  })

  it('skips blank, malformed and unknown lines', () => {
    expect(parsePhotoStreamLine('')).toBeNull()
    expect(parsePhotoStreamLine('{not json')).toBeNull()
    expect(parsePhotoStreamLine('{"type":"step","step":"teleport"}')).toBeNull()
    expect(parsePhotoStreamLine('{"type":"error","status":"x","message":1}')).toBeNull()
  })
})

describe('drainNdjson', () => {
  it('returns only complete lines and keeps the partial tail for the next chunk', () => {
    const first = drainNdjson('a\nb\nc', 0)
    expect(first).toEqual({ lines: ['a', 'b'], offset: 4 })
    expect(drainNdjson('a\nb\nc\nd', first.offset)).toEqual({ lines: ['c'], offset: 6 })
  })

  it('flushes an unterminated tail when final', () => {
    expect(drainNdjson('a\nb', 0, true)).toEqual({ lines: ['a', 'b'], offset: 3 })
    expect(drainNdjson('a\n', 2, true)).toEqual({ lines: [], offset: 2 })
  })
})

import { describe, expect, it } from 'vitest'

import {
  API_MULTIPART_MAX_BYTES,
  checkUploadSize,
  PHOTO_ENCODE_TARGET_BYTES,
  UPLOAD_LIMITS,
  type ByteRange
} from './uploadLimits.js'

describe('UPLOAD_LIMITS', () => {
  it.each(Object.entries(UPLOAD_LIMITS))('%s has 0 < min < max', (_kind, range: ByteRange) => {
    expect(range.minBytes).toBeGreaterThan(0)
    expect(range.minBytes).toBeLessThan(range.maxBytes)
  })

  it('the multipart cap covers every api-bound upload', () => {
    expect(API_MULTIPART_MAX_BYTES).toBeGreaterThanOrEqual(UPLOAD_LIMITS.recognizePhoto.maxBytes)
    expect(API_MULTIPART_MAX_BYTES).toBeGreaterThanOrEqual(UPLOAD_LIMITS.sharePhoto.maxBytes)
  })

  it('the browser encoder target fits under every api-bound max', () => {
    expect(PHOTO_ENCODE_TARGET_BYTES).toBeLessThan(UPLOAD_LIMITS.recognizePhoto.maxBytes)
    expect(PHOTO_ENCODE_TARGET_BYTES).toBeLessThan(UPLOAD_LIMITS.sharePhoto.maxBytes)
  })
})

describe('checkUploadSize', () => {
  const range: ByteRange = { minBytes: 10, maxBytes: 100 }

  it('accepts the bounds and rejects one byte outside them', () => {
    expect(checkUploadSize(9, range)).toBe('too-small')
    expect(checkUploadSize(10, range)).toBeNull()
    expect(checkUploadSize(100, range)).toBeNull()
    expect(checkUploadSize(101, range)).toBe('too-large')
  })

  it('treats an empty file as too small', () => {
    expect(checkUploadSize(0, range)).toBe('too-small')
  })
})

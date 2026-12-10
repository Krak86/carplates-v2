import { ApiError } from '@google/genai'
import { describe, expect, it } from 'vitest'

import { mapGeminiError } from './gemini-client.js'

describe('mapGeminiError', () => {
  it('maps a 429 to rate and everything else to unavailable', () => {
    expect(mapGeminiError(new ApiError({ message: 'quota', status: 429 }))).toBe('rate')
    expect(mapGeminiError(new ApiError({ message: 'oops', status: 503 }))).toBe('unavailable')
    expect(mapGeminiError(new ApiError({ message: 'bad', status: 400 }))).toBe('unavailable')
    expect(mapGeminiError(new Error('network'))).toBe('unavailable')
  })
})

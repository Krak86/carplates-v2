import { ServiceUnavailableException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { SpeechService } from './speech.service.js'

vi.stubEnv('ASR_LOCAL_URL', '')

describe('SpeechService without ASR_LOCAL_URL', () => {
  it('is off and throws ServiceUnavailableException', async () => {
    const off = new SpeechService()
    expect(off.enabled).toBe(false)
    await expect(off.transcribe(Buffer.alloc(0), 'en')).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})

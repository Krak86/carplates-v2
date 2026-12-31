import { BadRequestException, PayloadTooLargeException } from '@nestjs/common'
import { UPLOAD_LIMITS } from '@carplates/shared'
import type { FastifyRequest } from 'fastify'
import { describe, expect, it } from 'vitest'

import { readAudio } from './read-audio.js'

const { minBytes, maxBytes } = UPLOAD_LIMITS.speechAudio
const clip = (size: number, head = 'RIFF....WAVE'): Buffer => {
  const buffer = Buffer.alloc(size)
  buffer.write(head, 'latin1')
  return buffer
}
const request = (buffer: Buffer, fieldname = 'audio'): FastifyRequest =>
  ({ file: async () => ({ fieldname, toBuffer: async () => buffer }) }) as unknown as FastifyRequest

describe('readAudio', () => {
  it('returns a WAV clip', async () => {
    const wav = clip(minBytes)
    await expect(readAudio(request(wav))).resolves.toBe(wav)
  })

  it('rejects another field name, another format and a clip below the floor', async () => {
    await expect(readAudio(request(clip(minBytes), 'image'))).rejects.toBeInstanceOf(BadRequestException)
    await expect(readAudio(request(clip(minBytes, 'RIFF....WEBP')))).rejects.toBeInstanceOf(BadRequestException)
    await expect(readAudio(request(clip(minBytes - 1)))).rejects.toBeInstanceOf(BadRequestException)
  })

  it('rejects a clip above the limit', async () => {
    await expect(readAudio(request(clip(maxBytes + 1)))).rejects.toBeInstanceOf(PayloadTooLargeException)
  })
})

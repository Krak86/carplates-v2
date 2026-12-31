import { BadRequestException } from '@nestjs/common'
import { UPLOAD_LIMITS } from '@carplates/shared'
import type { FastifyRequest } from 'fastify'

import { readUploadPart } from '../common/read-upload-part.js'

export const AUDIO_FIELD = 'audio'
export const NOT_WAV_MESSAGE = 'Unsupported audio format - send a 16 kHz mono 16-bit WAV'

/** RIFF/WAVE by the magic bytes; the speech service checks the rest of the header. */
const isWav = (buf: Buffer): boolean =>
  buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WAVE'

export async function readAudio(req: FastifyRequest): Promise<Buffer> {
  const buffer = await readUploadPart(req, AUDIO_FIELD, UPLOAD_LIMITS.speechAudio, 'Audio')
  if (!isWav(buffer)) throw new BadRequestException(NOT_WAV_MESSAGE)
  return buffer
}

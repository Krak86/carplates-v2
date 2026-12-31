import { BadRequestException, PayloadTooLargeException } from '@nestjs/common'
import { checkUploadSize, type ByteRange } from '@carplates/shared'
import type { FastifyRequest } from 'fastify'

/**
 * The single file `field` of a multipart request, size-checked against the route's `UPLOAD_LIMITS` entry (never rely on the
 * multipart cap alone: that one is the largest of all routes, `API_MULTIPART_MAX_BYTES` in main.ts). The caller checks the
 * magic bytes. `noun` names the file in the error messages.
 */
export async function readUploadPart(
  req: FastifyRequest,
  field: string,
  range: ByteRange,
  noun: 'Image' | 'Audio'
): Promise<Buffer> {
  const part = await req.file()
  if (!part || part.fieldname !== field) {
    throw new BadRequestException(`Expected a multipart form with an "${field}" file field`)
  }
  let buffer: Buffer
  try {
    buffer = await part.toBuffer()
  } catch {
    throw new PayloadTooLargeException(`${noun} is too large`)
  }
  const size = checkUploadSize(buffer.byteLength, range)
  if (size === 'too-large') throw new PayloadTooLargeException(`${noun} is too large`)
  if (size === 'too-small') {
    const state = buffer.byteLength === 0 ? 'empty' : 'too small'
    throw new BadRequestException(`Uploaded ${noun.toLowerCase()} is ${state}`)
  }
  return buffer
}

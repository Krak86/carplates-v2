import { createZodDto } from 'nestjs-zod'
import { vinDecodeResponseSchema, vinFlagsFieldSchema, vinPatternFieldSchema } from '@carplates/shared'

export class VinDecodeDto extends createZodDto(
  vinDecodeResponseSchema.extend({ ...vinFlagsFieldSchema.shape, ...vinPatternFieldSchema.shape })
) {}

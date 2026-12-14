import { createZodDto } from 'nestjs-zod'
import { vinDecodeResponseSchema, vinFlagsFieldSchema } from '@carplates/shared'

export class VinDecodeDto extends createZodDto(vinDecodeResponseSchema.extend(vinFlagsFieldSchema.shape)) {}

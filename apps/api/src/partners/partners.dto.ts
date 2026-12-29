import { createZodDto } from 'nestjs-zod'
import { partnerKeyCreatedResponseSchema, partnerKeyListResponseSchema } from '@carplates/shared'

export class PartnerKeyListDto extends createZodDto(partnerKeyListResponseSchema) {}
export class PartnerKeyCreatedDto extends createZodDto(partnerKeyCreatedResponseSchema) {}

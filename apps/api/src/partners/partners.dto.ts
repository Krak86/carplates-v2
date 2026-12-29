import { createZodDto } from 'nestjs-zod'
import {
  partnerKeyCreatedResponseSchema,
  partnerKeyListResponseSchema,
  partnerUsageResponseSchema
} from '@carplates/shared'

export class PartnerKeyListDto extends createZodDto(partnerKeyListResponseSchema) {}
export class PartnerKeyCreatedDto extends createZodDto(partnerKeyCreatedResponseSchema) {}
export class PartnerUsageDto extends createZodDto(partnerUsageResponseSchema) {}

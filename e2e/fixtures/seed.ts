import { normalizePlate } from '@carplates/shared'

// Rows pinned by `scripts/src/seed.ts` ("Fixed rows the verification steps rely on"). Inputs go through normalizePlate.
export const SEED_PLATE = normalizePlate('ВЕ7116АА') // TOYOTA CAMRY 2018, VIN below
export const SEED_VIN = 'JT1BE32K900000001'
export const SEED_BRAND = 'TOYOTA'

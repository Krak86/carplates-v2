/**
 * Data insights (docs/data-insights-plan.md): shared constants and pure helpers for holding time, theft rate,
 * VIN consistency flags and auction price by age. Pure and dependency-free, so scripts, API and web agree.
 */

/** Minimum owner tenures in a (slug x age band) cell before holding-time numbers show. Below it: "not enough data". */
export const OWNERSHIP_MIN_TENURES = 200
/** Minimum registered cars of a model (fleet) before its theft rate shows. */
export const THEFT_MIN_FLEET = 2000
/** Minimum wanted-as-stolen cases of a model before its theft rate shows. */
export const THEFT_MIN_CASES = 5
/** A model's theft rate is highlighted (result-card chip) from this multiple of the all-model average. */
export const THEFT_CHIP_RATIO = 2
/** Minimum auction lots in an age band before its price shows. */
export const AUCTION_MIN_LOTS = 5

/** Age at purchase (years between make year and the owner's start) as a band; the same bands for every model. */
export const OWNERSHIP_AGE_BANDS = ['0-3', '4-7', '8-12', '13+'] as const
export type OwnershipAgeBand = (typeof OWNERSHIP_AGE_BANDS)[number]

/** Band of a vehicle's age in whole years; null when the age is unknown. A negative age (make year after the date) is 0-3. */
export function ownershipAgeBand(ageYears: number | null | undefined): OwnershipAgeBand | null {
  if (ageYears == null || !Number.isFinite(ageYears)) return null
  if (ageYears <= 3) return '0-3'
  if (ageYears <= 7) return '4-7'
  if (ageYears <= 12) return '8-12'
  return '13+'
}

/** Whether `n` reaches `min`; the one place a "not enough data" gate is spelled. */
export const hasEnoughData = (n: number | null | undefined, min: number): boolean => n != null && n >= min

// --- VIN model-year character (10th character) -------------------------------------------------------------------

/** 10th-character codes in year order: A = 1980 / 2010 ... Y = 2000 / 2030, 1 = 2001 / 2031 ... 9 = 2009 / 2039. */
const VIN_YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789'
const VIN_CYCLE_STARTS = [1980, 2010] as const

/** The two model years a VIN's 10th character can mean (30-year cycle); null for a non-17-char VIN or a code outside the table. */
export function vinYearCandidates(vin: string): [number, number] | null {
  const v = vin.trim().toUpperCase()
  if (v.length !== 17) return null
  const i = VIN_YEAR_CODES.indexOf(v[9] ?? '')
  if (i < 0) return null
  return [VIN_CYCLE_STARTS[0] + i, VIN_CYCLE_STARTS[1] + i]
}

/**
 * Whether the 10th character is a model year at all: mandatory for North American WMIs (first character 1-5, second a letter: a digit there is a
 * plain numeric chassis number, not a NA VIN); elsewhere it is often a plant or serial character, so the year check does not apply there.
 */
export const vinYearIsReliable = (vin: string): boolean => /^[1-5][A-Z]/i.test(vin.trim())

/**
 * True when the VIN's year character is off `makeYear` by more than `tolerance` years (a model year is often one
 * ahead of or behind the build year). False when it cannot tell: not 17 chars, unknown code, unreliable WMI, no make year.
 */
export function vinYearMismatch(vin: string, makeYear: number | null | undefined, tolerance = 1): boolean {
  if (makeYear == null || !vinYearIsReliable(vin)) return false
  const candidates = vinYearCandidates(vin)
  if (!candidates) return false
  return candidates.every(y => Math.abs(y - makeYear) > tolerance)
}

// --- WMI maker -> catalog make slug ------------------------------------------------------------------------------

/**
 * 3-char WMI -> catalog make slug (`brandSlug` form), only where the WMI reliably means that make. Left out on
 * purpose: WMIs of rebadged or shared platforms (Renault / PSA / Fiat vans, Opel, Nissan JN1, ZAZ Y6D, joint ventures
 * LFV / LSV ...), where the registered make legitimately differs from the maker.
 */
const WMI_CATALOG_MAKE: Readonly<Record<string, string>> = {
  KMH: 'hyundai',
  KMF: 'hyundai',
  KMC: 'hyundai',
  KMJ: 'hyundai',
  TMA: 'hyundai',
  '5NP': 'hyundai',
  KNA: 'kia',
  KNB: 'kia',
  KNC: 'kia',
  KND: 'kia',
  KNE: 'kia',
  U5Y: 'kia',
  U6Y: 'kia',
  '5XY': 'kia',
  JTD: 'toyota',
  JTE: 'toyota',
  JTK: 'toyota',
  JTM: 'toyota',
  JTN: 'toyota',
  JT2: 'toyota',
  JT3: 'toyota',
  JT4: 'toyota',
  JTH: 'lexus',
  JTJ: 'lexus',
  JT6: 'lexus',
  JT8: 'lexus',
  JF1: 'subaru',
  JF2: 'subaru',
  JHM: 'honda',
  JHL: 'honda',
  '1HG': 'honda',
  '2HG': 'honda',
  JH4: 'acura',
  JMZ: 'mazda',
  JM1: 'mazda',
  JM3: 'mazda',
  JN8: 'nissan',
  '1N4': 'nissan',
  '3N1': 'nissan',
  JNK: 'infiniti',
  JNR: 'infiniti',
  JS1: 'suzuki',
  JS2: 'suzuki',
  JS3: 'suzuki',
  JSA: 'suzuki',
  JA3: 'mitsubishi',
  JA4: 'mitsubishi',
  JMB: 'mitsubishi',
  JMY: 'mitsubishi',
  WVW: 'volkswagen',
  WVG: 'volkswagen',
  WV1: 'volkswagen',
  WV2: 'volkswagen',
  '1VW': 'volkswagen',
  WAU: 'audi',
  WBA: 'bmw',
  WBS: 'bmw',
  WBY: 'bmw',
  WMW: 'mini',
  WDB: 'mercedes-benz',
  WDC: 'mercedes-benz',
  WDD: 'mercedes-benz',
  W1K: 'mercedes-benz',
  WME: 'smart',
  WP0: 'porsche',
  WF0: 'ford',
  '1FA': 'ford',
  '1FT': 'ford',
  '1G1': 'chevrolet',
  '1GC': 'chevrolet',
  TMB: 'skoda',
  YV1: 'volvo',
  YV4: 'volvo',
  YS3: 'saab',
  SAJ: 'jaguar',
  SAL: 'land-rover',
  ZFF: 'ferrari',
  ZAR: 'alfa-romeo',
  ZAM: 'maserati',
  ZHW: 'lamborghini',
  '5YJ': 'tesla',
  '7SA': 'tesla',
  LRW: 'tesla',
  XTA: 'lada',
  LC0: 'byd',
  LGX: 'byd',
  LGW: 'great-wall',
  LVV: 'chery'
}

/** Catalog make slug for a VIN's WMI, or null when the WMI is unlisted or ambiguous (rebadged). */
export function wmiCatalogMake(vin: string): string | null {
  return WMI_CATALOG_MAKE[vin.trim().toUpperCase().slice(0, 3)] ?? null
}

/** True when the VIN's WMI names a make that differs from the registered catalog make; false when it cannot tell. */
export function wmiMakeMismatch(vin: string, registeredMakeSlug: string | null | undefined): boolean {
  const maker = wmiCatalogMake(vin)
  if (!maker || !registeredMakeSlug || maker === registeredMakeSlug) return false
  return !MAKE_FAMILIES.some(f => f.includes(maker) && f.includes(registeredMakeSlug))
}

/** Makes of one group that are built under each other's WMI (sister brands, rebadges): never a mismatch between them. */
const MAKE_FAMILIES: ReadonlyArray<readonly string[]> = [
  ['toyota', 'lexus', 'scion', 'daihatsu', 'subaru'],
  ['hyundai', 'kia', 'genesis'],
  ['nissan', 'infiniti', 'datsun'],
  ['honda', 'acura'],
  ['great-wall', 'haval', 'wey', 'tank', 'ora'],
  ['byd', 'denza', 'yangwang', 'fangchengbao'],
  ['chery', 'exeed', 'omoda', 'jaecoo', 'jetour'],
  ['volkswagen', 'audi', 'skoda', 'seat', 'cupra', 'porsche', 'bentley', 'lamborghini'],
  ['bmw', 'mini', 'rolls-royce'],
  ['mercedes-benz', 'smart', 'maybach'],
  ['ford', 'lincoln', 'mercury', 'mazda'],
  ['chevrolet', 'gmc', 'buick', 'cadillac', 'pontiac', 'oldsmobile', 'saturn', 'opel', 'daewoo'],
  ['jaguar', 'land-rover'],
  ['tesla'],
  ['lada', 'vaz', 'izh', 'gaz', 'zaz', 'azlk', 'uaz', 'moskvich']
]

/** Listed WMIs, for tests. */
export const WMI_CATALOG_MAKE_ENTRIES: ReadonlyArray<readonly [wmi: string, make: string]> =
  Object.entries(WMI_CATALOG_MAKE)

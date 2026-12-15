import { isLegacyCountry, lookupVdsModel, lookupWmi, type VinDecodeResponse } from '@carplates/shared'

import { VIN_GROUPS } from '@/components/vin/types'
import type {
  AirbagCoverage,
  DriveType,
  EngineLayout,
  FieldRow,
  GroupedFields,
  SchematicModel,
  VinGroup,
  VinSegment,
  VinSegmentId
} from '@/components/vin/types'

type Results = VinDecodeResponse['results']
export type FieldMap = ReadonlyMap<string, string>

export function toFieldMap(results: Results): FieldMap {
  return new Map(results.map(r => [r.variable, r.value]))
}

/** NHTSA fills non-applicable fields with this placeholder — a row with nothing to say. */
export function isNoiseValue(value: string): boolean {
  const v = value.trim().toLowerCase()
  return v === 'not applicable' || v === 'n/a'
}

// Decoder bookkeeping, shown as a banner (or not at all) rather than as spec rows.
const META_VARIABLES: ReadonlySet<string> = new Set([
  'Error Code',
  'Error Text',
  'Additional Error Text',
  'Suggested VIN',
  'Possible Values'
])

const IDENTITY = new Set([
  'Make',
  'Manufacturer Name',
  'Model',
  'Model Year',
  'Trim',
  'Trim2',
  'Series',
  'Series2',
  'Vehicle Type',
  'Body Class',
  'Vehicle Descriptor',
  'Base Price ($)'
])
const MANUFACTURING = /^Plant /
const SAFETY =
  /air bag|seat belt|pretensioner|tpms|tire pressure|anti-lock|abs\b|stability|traction|collision|brake support|braking|cruise|lane |blind spot|camera|cross traffic|parking|crash|headlamp|daytime|keyless|event data|adaptive|pedestrian|rear visibility|semiautomatic|automatic emergency|active safety|forward/i
const ENGINE =
  /^(engine|displacement|fuel|valve|turbo|electrification|other engine|cooling|supercharger|battery|charger|ev )/i
const BODY =
  /^(doors|drive type|transmission|number of seat|number of wheels|steering|axles|wheel|gross|curb|bed|cab|windows|track|brake system|body)/i

export function groupOf(variable: string): VinGroup | 'meta' {
  if (META_VARIABLES.has(variable)) return 'meta'
  if (IDENTITY.has(variable)) return 'identity'
  if (MANUFACTURING.test(variable)) return 'manufacturing'
  if (SAFETY.test(variable)) return 'safety'
  if (ENGINE.test(variable)) return 'engine'
  if (BODY.test(variable)) return 'body'
  return 'other'
}

/** Buckets decode rows into sections (in VIN_GROUPS order), dropping "Not Applicable" noise and decoder bookkeeping. */
export function groupFields(results: Results): GroupedFields[] {
  const buckets = new Map<VinGroup, FieldRow[]>(VIN_GROUPS.map(g => [g, []]))
  for (const r of results) {
    const group = groupOf(r.variable)
    if (group === 'meta' || isNoiseValue(r.value)) continue
    buckets.get(group)?.push({ variable: r.variable, value: r.value })
  }
  return VIN_GROUPS.flatMap(group => {
    const rows = buckets.get(group) ?? []
    return rows.length > 0 ? [{ group, rows }] : []
  })
}

/** Tidies numeric values NHTSA returns with float noise or without units. */
export function formatFieldValue(variable: string, value: string): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return value
  switch (variable) {
    case 'Displacement (CC)':
      return `${Math.round(n)} cc`
    case 'Displacement (CI)':
      return `${n.toFixed(1)} cu in`
    case 'Displacement (L)':
      return `${n.toFixed(1)} L`
    case 'Engine Brake (hp) From':
    case 'Engine Brake (hp) To':
      return `${Math.round(n)} hp`
    case 'Engine Power (kW)':
      return `${Math.round(n)} kW`
    default:
      return value
  }
}

// ---- VIN anatomy --------------------------------------------------------------------------------

export const VIN_SEGMENT_POSITIONS: Readonly<Record<VinSegmentId, string>> = {
  wmi: '1–3',
  vds: '4–8',
  check: '9',
  year: '10',
  plant: '11',
  serial: '12–17'
}

export function splitVin(vin: string): VinSegment[] | null {
  if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) return null
  const v = vin.toUpperCase()
  return [
    { id: 'wmi', start: 0, text: v.slice(0, 3) },
    { id: 'vds', start: 3, text: v.slice(3, 8) },
    { id: 'check', start: 8, text: v.slice(8, 9) },
    { id: 'year', start: 9, text: v.slice(9, 10) },
    { id: 'plant', start: 10, text: v.slice(10, 11) },
    { id: 'serial', start: 11, text: v.slice(11, 17) }
  ]
}

// 30-year cycle: A=2010 … Y=2030, then 1=2031 … 9=2039. I, O, Q, U, Z, 0 are never used.
export const YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789'

/** Both model years a position-10 character can mean (the VIN doesn't say which 30-year cycle). */
export function decodeYearChar(char: string): number[] {
  const i = YEAR_CODES.indexOf(char.toUpperCase())
  return i < 0 ? [] : [1980 + i, 2010 + i]
}

/** The cycle year NHTSA agrees with, else the latest plausible one (not beyond next year). */
export function resolveYear(
  char: string,
  nhtsaYear: string | undefined,
  now = new Date().getFullYear()
): number | null {
  const candidates = decodeYearChar(char)
  const match = candidates.find(y => String(y) === nhtsaYear)
  if (match) return match
  return [...candidates].reverse().find(y => y <= now + 1) ?? null
}

// ---- Country flag -------------------------------------------------------------------------------

const COUNTRY_CODES: Readonly<Record<string, string>> = {
  'SOUTH KOREA': 'KR',
  JAPAN: 'JP',
  GERMANY: 'DE',
  'UNITED STATES (USA)': 'US',
  'UNITED STATES': 'US',
  CHINA: 'CN',
  MEXICO: 'MX',
  CANADA: 'CA',
  'UNITED KINGDOM (UK)': 'GB',
  'UNITED KINGDOM': 'GB',
  FRANCE: 'FR',
  ITALY: 'IT',
  SPAIN: 'ES',
  'CZECH REPUBLIC (CZECHIA)': 'CZ',
  CZECHIA: 'CZ',
  SLOVAKIA: 'SK',
  POLAND: 'PL',
  TURKEY: 'TR',
  HUNGARY: 'HU',
  ROMANIA: 'RO',
  SWEDEN: 'SE',
  BELGIUM: 'BE',
  INDIA: 'IN',
  THAILAND: 'TH',
  BRAZIL: 'BR',
  RUSSIA: 'RU',
  UKRAINE: 'UA',
  PORTUGAL: 'PT',
  AUSTRIA: 'AT',
  NETHERLANDS: 'NL',
  SLOVENIA: 'SI',
  SERBIA: 'RS',
  INDONESIA: 'ID',
  MALAYSIA: 'MY',
  TAIWAN: 'TW',
  'SOUTH AFRICA': 'ZA',
  ARGENTINA: 'AR',
  FINLAND: 'FI',
  KAZAKHSTAN: 'KZ'
}

/** ISO 3166-1 alpha-2 for an NHTSA "Plant Country" name, or null when unmapped. */
export function countryIso(country: string | undefined): string | null {
  return (country ? COUNTRY_CODES[country.trim().toUpperCase()] : undefined) ?? null
}

/** Regional-indicator flag emoji for an NHTSA "Plant Country" name, or null when unmapped. */
export function countryFlag(country: string | undefined): string | null {
  const code = countryIso(country)
  if (!code) return null
  return String.fromCodePoint(...[...code].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))
}

/** Flag emoji for an ISO 3166-1 alpha-2 code. */
export function isoFlag(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))
}

/** Localized country name for an ISO code; `lang` is the app language (`ua` is the BCP-47 `uk`). */
export function countryName(iso: string, lang: string): string {
  return new Intl.DisplayNames([lang === 'ua' ? 'uk' : lang], { type: 'region' }).of(iso) ?? iso
}

/** SVG flags copied from flag-icons into `public/country-flags/` (MIT, see LICENSE.txt there); other countries show no flag. */
export const FLAG_CODES = [
  'ae',
  'al',
  'am',
  'ar',
  'at',
  'au',
  'az',
  'ba',
  'be',
  'bg',
  'br',
  'by',
  'ca',
  'ch',
  'cl',
  'cn',
  'co',
  'cu',
  'cy',
  'cz',
  'de',
  'dk',
  'dz',
  'ee',
  'eg',
  'es',
  'et',
  'fi',
  'fr',
  'gb',
  'ge',
  'gr',
  'hk',
  'hr',
  'hu',
  'id',
  'ie',
  'il',
  'in',
  'ir',
  'is',
  'it',
  'jp',
  'kg',
  'kp',
  'kr',
  'kz',
  'li',
  'lt',
  'lu',
  'lv',
  'ma',
  'mc',
  'md',
  'me',
  'mk',
  'mt',
  'mx',
  'my',
  'ng',
  'nl',
  'no',
  'nz',
  'pe',
  'ph',
  'pk',
  'pl',
  'pt',
  'py',
  'ro',
  'rs',
  'ru',
  'sa',
  'se',
  'sg',
  'si',
  'sk',
  'sm',
  'th',
  'tj',
  'tm',
  'tn',
  'tr',
  'tw',
  'ua',
  'us',
  'uy',
  'uz',
  've',
  'vn',
  'za'
] as const

/** The `country-flags/<slug>.svg` file for a country code; West Germany flies the German flag. Null for legacy states (drawn inline) or no flag file. */
export function flagSlug(code: string): string | null {
  const slug = code === 'DE-FRG' ? 'de' : code.toLowerCase()
  return (FLAG_CODES as readonly string[]).includes(slug) ? slug : null
}

/** Current countries by `Intl.DisplayNames`, former states (`SU`, `CSHH`, ...) by their own `country.<code>` key. */
export function countryLabel(code: string, lang: string, t: (key: string) => string): string {
  return isLegacyCountry(code) ? t(`country.${code}`) : countryName(code, lang)
}

// ---- Fallback for gaps in the NHTSA decode ------------------------------------------------------

export const FALLBACK_SOURCES = ['registry', 'wanted', 'auction', 'pattern', 'wmi', 'vds', 'yearCode'] as const
/** Where a value NHTSA didn't provide came from: our registry record, the police wanted list, a UA auction lot, the registry's cars with the same VIN prefix, the VIN's 3-char prefix, its 4th character (model family) or its 10th. */
export type FallbackSource = (typeof FALLBACK_SOURCES)[number]

export type Derived<T> = { value: T; source: FallbackSource }

export type VinFallback = {
  make?: Derived<string>
  model?: Derived<string>
  year?: Derived<number>
  /** ISO 3166-1 alpha-2. */
  country?: Derived<string>
}

type RegistryHint = { brand?: string | null; model?: string | null; makeYear?: number | null }

/** Make / model / year another of our VIN-keyed sources (wanted list, auction lots) holds for this VIN; fills what the registry lacks. */
export type OtherSourceHint = {
  brand?: string | null
  model?: string | null
  year?: number | null
  source: 'wanted' | 'auction' | 'pattern'
}

export type VehiclePart = { key: 'make' | 'model' | 'year'; text: string; source: FallbackSource | undefined }

/** Make / model / year for a headline: the NHTSA value, else the fallback (tagged with its source). Empty when neither has any. */
export function vehicleParts(fields: FieldMap, fallback: VinFallback): VehiclePart[] {
  return (
    [
      { key: 'make', text: fields.get('Make'), derived: fallback.make },
      { key: 'model', text: fields.get('Model'), derived: fallback.model },
      { key: 'year', text: fields.get('Model Year'), derived: fallback.year }
    ] as const
  ).flatMap(p => {
    const text = p.text ?? (p.derived ? String(p.derived.value) : undefined)
    return text ? [{ key: p.key, text, source: p.text ? undefined : p.derived?.source }] : []
  })
}

/**
 * Fills only what NHTSA left empty. Priority: NHTSA > our registry record for this VIN > other VIN-keyed sources (wanted list, auction lots) > VIN-prefix table > year code.
 * Nothing here overwrites a decoded value, and each value carries its source so the UI can label it.
 */
export function buildFallback(
  vin: string,
  fields: FieldMap,
  registry: RegistryHint | undefined,
  others: readonly OtherSourceHint[] = []
): VinFallback {
  // Per field the first hint that has it (callers list them best first).
  const other = (
    field: 'brand' | 'model' | 'year'
  ): { value: string | number; source: OtherSourceHint['source'] } | null => {
    for (const o of others) {
      const value = o[field]
      if (value) return { value, source: o.source }
    }
    return null
  }
  const otherBrand = other('brand')
  const otherModel = other('model')
  const otherYear = other('year')
  const out: VinFallback = {}
  const wmi = lookupWmi(vin)
  const vds = lookupVdsModel(vin)

  if (!fields.get('Make')) {
    if (registry?.brand) out.make = { value: registry.brand, source: 'registry' }
    else if (otherBrand) out.make = { value: String(otherBrand.value), source: otherBrand.source }
    // The 4th-character table carries a clean make; some WMI makes carry the plant ("Kia (Slovakia)") and match nothing.
    else if (vds) out.make = { value: vds.make, source: 'vds' }
    else if (wmi?.make) out.make = { value: wmi.make, source: 'wmi' }
  }
  if (!fields.get('Model')) {
    // The 4th-character model only stands in when the make is the one it belongs to.
    const knownBrand = registry?.brand ?? otherBrand?.value?.toString()
    const makeMatches = !knownBrand || knownBrand.toUpperCase() === vds?.make.toUpperCase()
    if (registry?.model) out.model = { value: registry.model, source: 'registry' }
    else if (otherModel) out.model = { value: String(otherModel.value), source: otherModel.source }
    else if (vds && makeMatches && !fields.get('Make')) out.model = { value: vds.model, source: 'vds' }
  }
  if (!fields.get('Plant Country') && wmi) out.country = { value: wmi.country, source: 'wmi' }

  if (!fields.get('Model Year')) {
    const yearChar = splitVin(vin)?.find(s => s.id === 'year')?.text
    const coded = yearChar ? resolveYear(yearChar, registry?.makeYear?.toString()) : null
    if (registry?.makeYear) out.year = { value: registry.makeYear, source: 'registry' }
    else if (otherYear) out.year = { value: Number(otherYear.value), source: otherYear.source }
    else if (coded) out.year = { value: coded, source: 'yearCode' }
  }
  return out
}

const NORTH_AMERICA = new Set(['US', 'CA', 'MX'])

/**
 * The manufacturer to show. NHTSA files some European prefixes under the importer's US address (U5Y = "HYUNDAI-KIA AMERICA
 * TECHNICAL CENTER") and gives no plant country; when the prefix table puts the car outside North America we show the
 * prefix maker instead of that importer. `derived` marks a value NHTSA did not supply.
 */
export function manufacturerOf(
  fields: FieldMap,
  fallback: VinFallback
): { value: string | undefined; derived: boolean } {
  const nhtsa = fields.get('Manufacturer Name')
  const importerOnly =
    !!nhtsa && !fields.get('Plant Country') && !!fallback.country && !NORTH_AMERICA.has(fallback.country.value)
  if (nhtsa && !importerOnly) return { value: nhtsa, derived: false }
  const own = fallback.make?.value
  return own ? { value: own, derived: true } : { value: nhtsa, derived: false }
}

/** NHTSA fuel names → the registry keywords the shared fuel resolver (and the RDW powertrain filter) understand. */
const REGISTRY_FUEL_BY_NHTSA: readonly (readonly [RegExp, string])[] = [
  [/electric/i, 'ЕЛЕКТРО'],
  [/diesel/i, 'ДИЗЕЛЬНЕ'],
  [/gasoline|petrol/i, 'БЕНЗИН'],
  [/hydrogen|fuel cell/i, 'ВОДЕНЬ'],
  [/natural gas|propane|lpg|cng/i, 'ГАЗ']
]

/** Registry `kind` text for the vehicle shape, so the RDW / catalog matchers pick the right vehicle kinds. */
function registryKindFor(fields: FieldMap): string | undefined {
  const type = fields.get('Vehicle Type') ?? ''
  if (vehicleShape(fields) === 'motorcycle') return 'МОТОЦИКЛ'
  if (/passenger car|multipurpose/i.test(type)) return 'ЛЕГКОВИЙ'
  if (/truck/i.test(type)) return 'ВАНТАЖНИЙ'
  if (/bus/i.test(type)) return 'АВТОБУС'
  return undefined
}

export type TypicalLookup = {
  brand: string
  model: string
  year: number | null
  kind?: string
  fuel?: string
  capacity: number | null
  /** Distinct fallback sources behind make / model / year — non-empty means the match inputs are themselves estimates. */
  inputSources: FallbackSource[]
}

/**
 * What to look the VIN's make / model / year up by in the NL-register, catalog and emissions data. NHTSA first, then the
 * ≈ fallback; null without a make and model (a VIN-prefix-only make can't match anything).
 */
export function typicalLookup(fields: FieldMap, fallback: VinFallback): TypicalLookup | null {
  const brand = fields.get('Make') ?? fallback.make?.value
  const model = fields.get('Model') ?? fallback.model?.value
  if (!brand || !model) return null

  const yearText = Number(fields.get('Model Year'))
  const year = yearText > 0 ? yearText : (fallback.year?.value ?? null)
  const nhtsaFuel = fields.get('Fuel Type - Primary') ?? ''
  const liters = displacementLiters(fields)
  const used = [
    fields.get('Make') ? null : fallback.make,
    fields.get('Model') ? null : fallback.model,
    yearText > 0 ? null : fallback.year
  ]
  const sources = new Set(used.flatMap(d => (d ? [d.source] : [])))

  return {
    brand,
    model,
    year,
    kind: registryKindFor(fields),
    fuel: REGISTRY_FUEL_BY_NHTSA.find(([re]) => re.test(nhtsaFuel))?.[1],
    capacity: liters ? Math.round(liters * 1000) : null,
    inputSources: FALLBACK_SOURCES.filter(s => sources.has(s))
  }
}

/** The distinct sources used, in a stable order — drives the explanation note. */
export function fallbackSources(fallback: VinFallback): FallbackSource[] {
  const used = new Set(Object.values(fallback).map(d => d.source))
  return FALLBACK_SOURCES.filter(s => used.has(s))
}

// ---- Equipment parsing --------------------------------------------------------------------------

/** "1st and 2nd Rows", "1st Row (Driver and Passenger)", "All Rows", … → rows + which sides. */
export function parseAirbagLocations(value: string | undefined): AirbagCoverage | null {
  if (!value || isNoiseValue(value)) return null
  const rows = new Set<number>()
  for (const m of value.matchAll(/(\d)(?:st|nd|rd|th)/gi)) rows.add(Number(m[1]))
  if (/all rows/i.test(value)) [1, 2, 3].forEach(r => rows.add(r))
  if (rows.size === 0 && !/driver|passenger/i.test(value)) return null
  const driver = /driver/i.test(value)
  const passenger = /passenger/i.test(value)
  const both = !driver && !passenger
  return { rows: [...rows].sort(), driver: driver || both, passenger: passenger || both }
}

export function parseDriveType(value: string | undefined): DriveType | null {
  if (!value) return null
  if (/4wd|awd|all-wheel|4-wheel|4x4/i.test(value)) return 'awd'
  if (/fwd|front-wheel/i.test(value)) return 'fwd'
  if (/rwd|rear-wheel/i.test(value)) return 'rwd'
  return null
}

export function parseSteeringSide(value: string | undefined): 'lhd' | 'rhd' | null {
  if (!value) return null
  if (/left/i.test(value) || /\blhd\b/i.test(value)) return 'lhd'
  if (/right/i.test(value) || /\brhd\b/i.test(value)) return 'rhd'
  return null
}

export function parseTpms(value: string | undefined): 'direct' | 'indirect' | null {
  if (!value) return null
  if (/indirect/i.test(value)) return 'indirect'
  if (/direct/i.test(value)) return 'direct'
  return null
}

export function parseEngineLayout(value: string | undefined): EngineLayout | null {
  if (!value) return null
  if (/in-?line|straight/i.test(value)) return 'inline'
  if (/^v|v-shaped/i.test(value)) return 'v'
  if (/flat|boxer|opposed/i.test(value)) return 'flat'
  return 'other'
}

export function buildSchematicModel(fields: FieldMap): SchematicModel {
  const airbags = {
    front: parseAirbagLocations(fields.get('Front Air Bag Locations')),
    side: parseAirbagLocations(fields.get('Side Air Bag Locations')),
    curtain: parseAirbagLocations(fields.get('Curtain Air Bag Locations')),
    knee: parseAirbagLocations(fields.get('Knee Air Bag Locations'))
  }
  const declaredRows = Number(fields.get('Number of Seat Rows'))
  const airbagRows = Object.values(airbags).flatMap(a => a?.rows ?? [])
  const rows = declaredRows >= 1 ? declaredRows : Math.max(2, ...airbagRows)
  const doors = Number(fields.get('Doors'))
  return {
    doors: doors >= 1 ? doors : null,
    rows: Math.min(3, Math.max(1, Math.round(rows))),
    rowsInferred: !(declaredRows >= 1),
    drive: parseDriveType(fields.get('Drive Type')),
    tpms: parseTpms(fields.get('Tire Pressure Monitoring System (TPMS) Type')),
    airbags
  }
}

// ---- Engine / weight ----------------------------------------------------------------------------

export function displacementLiters(fields: FieldMap): number | null {
  const l = Number(fields.get('Displacement (L)'))
  if (l > 0) return l
  const cc = Number(fields.get('Displacement (CC)'))
  return cc > 0 ? cc / 1000 : null
}

const HP_PER_KW = 1.34102

/** Horsepower/kW from whichever of the two NHTSA reports (they often give only one). */
export function enginePower(fields: FieldMap): { hp: number | null; kw: number | null } {
  const hp = Number(fields.get('Engine Brake (hp) From'))
  const kw = Number(fields.get('Engine Power (kW)'))
  const hasHp = hp > 0
  const hasKw = kw > 0
  return {
    hp: hasHp ? Math.round(hp) : hasKw ? Math.round(kw * HP_PER_KW) : null,
    kw: hasKw ? Math.round(kw) : hasHp ? Math.round(hp / HP_PER_KW) : null
  }
}

/** Whether the engine card has anything to show (mirrors what VinEngineCard renders). */
export function hasEngineData(fields: FieldMap): boolean {
  return !!(
    Number(fields.get('Engine Number of Cylinders')) ||
    displacementLiters(fields) ||
    enginePower(fields).hp ||
    fields.get('Fuel Type - Primary') ||
    [
      'Engine Model',
      'Valve Train Design',
      'Engine Configuration',
      'Turbo',
      'Electrification Level',
      'Transmission Style'
    ].some(v => fields.get(v))
  )
}

/** Whether the origin card has anything to show: decoded plant/maker, or a prefix-derived country/make. */
export function hasOriginData(fields: FieldMap, fallback: VinFallback): boolean {
  return !!(
    fields.get('Plant City') ||
    fields.get('Plant Country') ||
    fields.get('Manufacturer Name') ||
    fallback.country ||
    fallback.make
  )
}

/** US GVWR class 1-8 out of "Class 1C: 4,001 - 5,000 lb (1,814 - 2,268 kg)". */
export function gvwrClass(value: string | undefined): number | null {
  const m = value?.match(/class\s*(\d)/i)
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 8 ? n : null
}

// ---- Safety assists -----------------------------------------------------------------------------

export const ASSISTS = [
  { key: 'abs', variable: 'Antilock Braking System (ABS)' },
  { key: 'esc', variable: 'Electronic Stability Control (ESC)' },
  { key: 'tc', variable: 'Traction Control' },
  { key: 'fcw', variable: 'Forward Collision Warning (FCW)' },
  { key: 'dbs', variable: 'Dynamic Brake Support (DBS)' },
  { key: 'aeb', variable: 'Pedestrian Automatic Emergency Braking (PAEB)' },
  { key: 'acc', variable: 'Adaptive Cruise Control (ACC)' },
  { key: 'ldw', variable: 'Lane Departure Warning (LDW)' },
  { key: 'lka', variable: 'Lane Keeping Assistance (LKA)' },
  { key: 'cib', variable: 'Crash Imminent Braking (CIB)' },
  { key: 'rearAeb', variable: 'Rear Automatic Emergency Braking' },
  { key: 'lca', variable: 'Lane Centering Assistance' },
  { key: 'bsw', variable: 'Blind Spot Warning (BSW)' },
  { key: 'bsi', variable: 'Blind Spot Intervention (BSI)' },
  { key: 'rcta', variable: 'Rear Cross Traffic Alert' },
  { key: 'adb', variable: 'Adaptive Driving Beam (ADB)' },
  { key: 'parking', variable: 'Parking Assist' },
  { key: 'camera', variable: 'Backup Camera' },
  { key: 'keyless', variable: 'Keyless Ignition' },
  { key: 'drl', variable: 'Daytime Running Light (DRL)' }
] as const

export type AssistKey = (typeof ASSISTS)[number]['key']
export type AssistLevel = 'standard' | 'optional'

/** "Standard"/"Yes" → standard, "Optional" → optional, anything else (absent, "No", N/A) → null. */
export function assistLevel(value: string | undefined): AssistLevel | null {
  if (!value) return null
  if (/^(standard|yes)/i.test(value)) return 'standard'
  if (/optional/i.test(value)) return 'optional'
  return null
}

/** NHTSA "SAE Automation Level From/To" ("Level 2 - Partial Automation", "2", …) → 0-5; null when empty or unparsable. */
export function parseSaeLevel(value: string | undefined): number | null {
  const m = value?.match(/\b([0-5])\b/)
  return m ? Number(m[1]) : null
}

/** The SAE range the decode reports, `from <= to`; null when neither end is filled. */
export function saeLevelRange(fields: FieldMap): { from: number; to: number } | null {
  const from = parseSaeLevel(fields.get('SAE Automation Level From'))
  const to = parseSaeLevel(fields.get('SAE Automation Level To'))
  if (from === null && to === null) return null
  const lo = from ?? to ?? 0
  const hi = to ?? from ?? 0
  return { from: Math.min(lo, hi), to: Math.max(lo, hi) }
}

export type TeslaHardware = 'hw1' | 'hw2' | 'hw23' | 'hw34'

/**
 * Tesla "Autopilot hardware" generation, estimated from the model year only (the VIN does not encode it; the switch-overs fell
 * mid-year). Says nothing about software: FSD / paid Autopilot features have no public per-VIN source. Null for other makes.
 */
export function teslaHardware(fields: FieldMap): TeslaHardware | null {
  if (!/^tesla\b/i.test(fields.get('Make') ?? '')) return null
  const year = Number(fields.get('Model Year'))
  if (!Number.isFinite(year) || year < 2014) return null
  if (year <= 2016) return 'hw1'
  if (year <= 2018) return 'hw2'
  if (year <= 2022) return 'hw23'
  return 'hw34'
}

export function hasAssists(fields: FieldMap): boolean {
  return (
    saeLevelRange(fields) !== null ||
    teslaHardware(fields) !== null ||
    ASSISTS.some(a => assistLevel(fields.get(a.variable)) !== null)
  )
}

export type VehicleShape = 'car' | 'motorcycle'

/** Which schematic fits this vehicle: cars/trucks/MPVs get the car plan, bikes their own, everything else (bus, trailer…) none. */
export function vehicleShape(fields: FieldMap): VehicleShape | null {
  const type = fields.get('Vehicle Type') ?? ''
  const body = fields.get('Body Class') ?? ''
  if (/motorcycle|moped|scooter/i.test(type) || /^motorcycle/i.test(body)) return 'motorcycle'
  if (/passenger car|multipurpose|truck|incomplete/i.test(type)) return 'car'
  return type === '' && body !== '' && !/bus|trailer/i.test(body) ? 'car' : null
}

/** A car plan with nothing but guessed seats is just a decoration — only draw it when the decode told us something. */
export function hasCarSchematicData(model: SchematicModel): boolean {
  const { front, side, curtain, knee } = model.airbags
  return !!(
    model.drive ||
    model.tpms ||
    model.doors !== null ||
    front ||
    side ||
    curtain ||
    knee ||
    !model.rowsInferred
  )
}

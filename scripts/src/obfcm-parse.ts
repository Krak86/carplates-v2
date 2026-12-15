import { FUEL_REAL_MIN_N, isPlausibleFuelRealGap, makeKey, modelKey } from '@carplates/shared'
import type { FuelRealCategory, FuelRealPowertrain } from '@carplates/shared'
import type { FuelRealWorldInsert } from '@carplates/db'

import { num, quantile } from './traficom-parse.js'

/** Columns the ingest reads (header names of the JRC OBFCM M1 file; their order does not matter). */
export const REQUIRED_COLUMNS = [
  'EEA_year',
  'EEA_Fm',
  'EEA_Ft',
  'EEA_Mh',
  'EEA_Cn',
  'EEA_Ewltp',
  'EEA_Fc',
  'EEA_Ec',
  'EEA_Ep',
  'RW_CO2',
  'RW_FC',
  'RW_EC',
  'RW_eds',
  'gap_percentage'
] as const
export type ObfcmColumn = (typeof REQUIRED_COLUMNS)[number]

/** Header names to column positions; throws when a column the ingest needs is missing (the format changed). */
export function headerIndex(header: readonly string[]): Record<ObfcmColumn, number> {
  const out = {} as Record<ObfcmColumn, number>
  const missing: string[] = []
  for (const name of REQUIRED_COLUMNS) {
    const i = header.indexOf(name)
    if (i < 0) missing.push(name)
    else out[name] = i
  }
  if (missing.length > 0) throw new Error(`OBFCM header lacks column(s): ${missing.join(', ')}`)
  return out
}

/** Plausibility windows per measure: a sensor glitch (0 l/100 km, 900 kWh/100 km) must not become part of a median. */
const BOUNDS = {
  l100: [0.5, 40],
  co2: [1, 1000],
  kwh100: [1, 100],
  eds: [0, 100],
  officialL100: [0.1, 40],
  officialCo2: [1, 600],
  cc: [500, 8000],
  kw: [10, 1000]
} as const satisfies Record<string, readonly [number, number]>

const within = (v: number | null, [lo, hi]: readonly [number, number]): number | null =>
  v != null && v >= lo && v <= hi ? v : null

const MIN_YEAR = 2015
const MAX_YEAR = 2035

// ---------------------------------------------------------------------------------------------------------------------
// Manufacturer (EEA_Mh) -> brand. `EEA_Mh` is the legal entity ("FORD WERKE GMBH", "STELLANTIS AUTO"), not the brand, and
// several entities build more than one brand. Each entry names a default brand; `rules` split the shared ones by the start
// of the commercial name (`EEA_Cn`), first match wins. A manufacturer that is not listed is skipped (counted in the log).
// ---------------------------------------------------------------------------------------------------------------------

type Rule = readonly [RegExp, string]
type MhEntry = { make: string; rules?: readonly Rule[] }

const PEUGEOT_CITROEN_OPEL_DS: readonly Rule[] = [
  [/^(DS\s?\d|\d\sCROSSBACK|DS$)/i, 'DS'],
  [
    /^(CORSA|ASTRA|MOKKA|CROSSLAND|GRANDLAND|INSIGNIA|ZAFIRA|COMBO|VIVARO|MERIVA|ADAM|KARL|ANTARA|MOVANO|ROCKS|FRONTERA)\b/i,
    'Opel'
  ],
  [/^(C\s?\d|C-|GRAND\sC|BERLINGO|JUMPY|SPACE\s?TOURER|DISPATCH|AMI\b|CITRO|CACTUS)/i, 'Citroen'],
  [/^(\d{3,4}\b|PARTNER|RIFTER|EXPERT|TRAVELLER|BOXER|TEPEE|PEUGEOT)/i, 'Peugeot']
]

const STELLANTIS_ITALY: readonly Rule[] = [
  [/^(COMPASS|RENEGADE|WRANGLER|AVENGER|CHEROKEE|GRAND CHEROKEE|GLADIATOR|JEEP)\b/i, 'Jeep'],
  [/^(YPSILON|LANCIA)\b/i, 'Lancia'],
  [/^ABARTH/i, 'Abarth']
]

/** Explicit map: every manufacturer entity of the 2021-2023 file, including their spelling variants. */
export const MH_MAP: Readonly<Record<string, MhEntry>> = {
  RENAULT: {
    make: 'Renault',
    rules: [
      [/^(DUSTER|SANDERO|JOGGER|LOGAN|LODGY|SPRING)\b/i, 'Dacia'],
      [/^(ASX|COLT)\b/i, 'Mitsubishi'],
      [/^A\d{3}\b/i, 'Alpine']
    ]
  },
  DACIA: { make: 'Dacia' },
  ALPINE: { make: 'Alpine' },
  VOLKSWAGEN: { make: 'Volkswagen' },
  SKODA: { make: 'Skoda' },
  SEAT: { make: 'Seat', rules: [[/^(CUPRA|FORMENTOR|BORN|TAVASCAN|TERRAMAR)\b/i, 'Cupra']] },
  'AUDI AG': { make: 'Audi' },
  'AUDI SPORT': { make: 'Audi' },
  'AUDI HUNGARIA': { make: 'Audi' },
  PORSCHE: { make: 'Porsche' },
  BENTLEY: { make: 'Bentley' },
  LAMBORGHINI: { make: 'Lamborghini' },
  BUGATTI: { make: 'Bugatti' },
  'MERCEDES-BENZ AG': { make: 'Mercedes-Benz', rules: [[/^(SMART|FORTWO|FORFOUR|EQ\s?FOR|#\d)/i, 'Smart']] },
  'MERCEDES AMG': { make: 'Mercedes-Benz' },
  'BMW AG': {
    make: 'BMW',
    rules: [[/^(COOPER|ONE\b|COUNTRYMAN|JOHN COOPER|CLUBMAN|MINI|ACEMAN|PACEMAN)/i, 'Mini']]
  },
  'BMW GMBH': { make: 'BMW' },
  'ROLLS ROYCE': { make: 'Rolls-Royce' },
  'ROLLS-ROYCE': { make: 'Rolls-Royce' },
  'FORD WERKE GMBH': { make: 'Ford' },
  'FORD MOTOR COMPANY': { make: 'Ford' },
  'FORD MOTOR AUSTRALIA': { make: 'Ford' },
  'CNG TECHNIK': { make: 'Ford' },
  TOYOTA: { make: 'Toyota', rules: [[/^(LEXUS|[A-Z]{2}\d{3}H?\b)/i, 'Lexus']] },
  'TOYOTA MOTOR CORPORATION': { make: 'Toyota', rules: [[/^LEXUS\b/i, 'Lexus']] },
  'MAGYAR SUZUKI': { make: 'Suzuki' },
  'SUZUKI MOTOR CORPORATION': { make: 'Suzuki' },
  MAZDA: { make: 'Mazda' },
  'MAZDA EUROPE': { make: 'Mazda' },
  SUBARU: { make: 'Subaru' },
  'HONDA MOTOR CO': { make: 'Honda' },
  'NISSAN AUTOMOTIVE EUROPE': { make: 'Nissan' },
  'MITSUBISHI MOTORS CORPORATION': { make: 'Mitsubishi' },
  'MITSUBISHI MOTORS THAILAND': { make: 'Mitsubishi' },
  HYUNDAI: { make: 'Hyundai' },
  'HYUNDAI CZECH': { make: 'Hyundai' },
  'HYUNDAI ASSAN': { make: 'Hyundai' },
  KIA: { make: 'Kia' },
  'KIA SLOVAKIA': { make: 'Kia' },
  SSANGYONG: { make: 'SsangYong' },
  'KG MOBILITY': { make: 'SsangYong' },
  VOLVO: { make: 'Volvo', rules: [[/^POLESTAR\b/i, 'Polestar']] },
  GEELY: { make: 'Lynk & Co' },
  'SAIC MOTOR CORPORATION': { make: 'MG' },
  'JAGUAR LAND ROVER LIMITED': {
    make: 'Land Rover',
    rules: [[/^(JAGUAR|E-PACE|F-PACE|I-PACE|F-TYPE|XE\b|XF\b|XJ\b)/i, 'Jaguar']]
  },
  'GENERAL MOTORS HOLDINGS': { make: 'Chevrolet', rules: [[/^XT\d/i, 'Cadillac']] },
  MASERATI: { make: 'Maserati' },
  FERRARI: { make: 'Ferrari' },
  'ALFA ROMEO': { make: 'Alfa Romeo' },
  CHRYSLER: { make: 'Jeep' },
  'FIAT GROUP': { make: 'Fiat', rules: STELLANTIS_ITALY },
  'STELLANTIS EUROPE': { make: 'Fiat', rules: STELLANTIS_ITALY },
  'STELLANTIS AUTO': { make: 'Peugeot', rules: PEUGEOT_CITROEN_OPEL_DS },
  PSA: { make: 'Peugeot', rules: PEUGEOT_CITROEN_OPEL_DS },
  'AUTOMOBILES PEUGEOT': { make: 'Peugeot', rules: PEUGEOT_CITROEN_OPEL_DS },
  'AUTOMOBILES CITROEN': { make: 'Citroen', rules: PEUGEOT_CITROEN_OPEL_DS },
  'OPEL AUTOMOBILE': { make: 'Opel', rules: PEUGEOT_CITROEN_OPEL_DS }
}

/** Leading words that repeat the brand inside the commercial name ("TOYOTA COROLLA", "CITROËN C5 AIRCROSS", "MAZDA CX-60"). */
const MAKE_WORDS =
  'TOYOTA|LEXUS|MAZDA|HYUNDAI|KIA|SUZUKI|NISSAN|MITSUBISHI|HONDA|SUBARU|SEAT|CUPRA|SKODA|FIAT|ALFA ROMEO|ALFA|JEEP|JAGUAR|LAND ROVER|BMW|MINI|AUDI|VW|VOLKSWAGEN|PEUGEOT|OPEL|CITRO.N|MG|SSANGYONG|FORD|RENAULT|DACIA|VOLVO|PORSCHE|MERCEDES-BENZ|MERCEDES'
const LEADING_MAKE_RE = new RegExp(String.raw`^(?:${MAKE_WORDS})(?:\s+|-)(?=\S)`, 'i')
/** Marketing / engine tails and the powertrain words (the powertrain is its own column): everything from here on is dropped. */
const TAIL_RE =
  /\s+(?:E-?TECH|(?:PLUG-?IN\s+)?(?:HYBRID|HEV|PHEV|PHV|EHYBRID|E-HYBRID|MHEV)|BLUE\s?HDI|PURETECH|ACTIVE\s?PACK|ALLURE|FEEL\b|SHINE\b|S&S|CDTI|\d(?:[.,]\d)?\s?(?:L\b|TDI|TSI|T-GDI|TGDI|GDI|CRDI|TD\b|I\b)|\d{2,3}\s?CV\b).*$/i
/** Segments of "NUEVO / C4 / BLUEHDI ..." that carry no model information. */
const NOISE_SEGMENTS: ReadonlySet<string> = new Set(['NUEVO', 'SUV', 'N', 'NEW'])

/** The commercial name without brand repeat, trim, engine and powertrain words ("T-CROSS / 1.0 / TSI" -> "T-CROSS"). */
export function cleanModelName(cn: string): string {
  const segments = cn
    .split(/\s\/\s/)
    .map(s => s.trim())
    .filter(Boolean)
  while (segments.length > 1 && NOISE_SEGMENTS.has(segments[0]!.toUpperCase())) segments.shift()
  let name = segments[0] ?? ''
  if (/^GRAND$/i.test(name) && segments[1]) name = `${name} ${segments[1]}`
  // "KORANDO/SILBER/UVO", "TUCSON.IX35", "SX4, SUZUKI SX4": the first name only ("2.0" keeps its dot).
  name = name.split(/[/,]|\.(?=\s|[A-Za-z])/)[0]!
  name = name
    .replace(/[^\p{L}\p{N}\s&+#:!'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  name = name.replace(/^(?:NUEVO|NEW)\s+/i, '')
  for (let i = 0; i < 2; i++) name = name.replace(LEADING_MAKE_RE, '')
  name = name.replace(/^N\s?(?=\d{3,4}\b)/i, '') // "N 3008" / "N208": Spanish "nuevo"
  name = name.replace(TAIL_RE, '').replace(/:.*$/, '').trim()
  return name
}

/** The brand of one vehicle from its manufacturer entity + commercial name; null for an entity that is not mapped. */
export function resolveMake(mh: string, cn: string): string | null {
  const entry = MH_MAP[mh.trim().toUpperCase()]
  if (!entry) return null
  const raw = cn.replace(/\s+/g, ' ').trim()
  const cleaned = cleanModelName(cn)
  for (const [re, make] of entry.rules ?? []) if (re.test(raw) || re.test(cleaned)) return make
  return entry.make
}

/** The model text stored for a brand: DS models drop their "DS" (the registry has "7 CROSSBACK", not "DS 7 CROSSBACK"). */
export function modelFor(make: string, cn: string): string {
  const name = cleanModelName(cn)
  return make === 'DS' ? name.replace(/^DS\s?(?=\d)/i, '') : name
}

/** `EEA_Fm` M / H / P. Anything else (a battery-only or fuel-cell car) is not in this table. */
export function powertrainOf(fm: string | undefined): FuelRealPowertrain | null {
  switch (fm?.trim().toUpperCase()) {
    case 'M':
      return 'ice'
    case 'H':
      return 'hev'
    case 'P':
      return 'phev'
    default:
      return null
  }
}

/** `EEA_Ft` "PETROL", "DIESEL", "PETROL/ELECTRIC", "DIESEL/ELECTRIC": the combustion fuel; electric-only has no row. */
export function fuelCategoryOf(ft: string | undefined): FuelRealCategory | null {
  const s = ft?.trim().toUpperCase() ?? ''
  if (!s || s === 'ELECTRIC') return null
  if (s.startsWith('PETROL')) return 'petrol'
  if (s.startsWith('DIESEL')) return 'diesel'
  return 'other'
}

/** One vehicle, cleaned. A measure that is missing or out of bounds is null. */
export type ObfcmVehicle = {
  make: string
  model: string
  makeKey: string
  modelKey: string
  year: number
  fuelCategory: FuelRealCategory
  powertrain: FuelRealPowertrain
  rwL100: number | null
  rwKwh100: number | null
  rwCo2: number | null
  officialL100: number | null
  officialCo2: number | null
  gapPct: number | null
  /** The vehicle had a gap value outside -30..+150 % (dropped from the gap statistics only, its fuel figures stay). */
  gapOutlier: boolean
  edsPct: number | null
  cc: number | null
  kw: number | null
}

/** Why a row was not kept (the log shows the totals, so a format change shows up as one reason exploding). */
export type SkipReason = 'unmapped' | 'noModel' | 'noFuel' | 'noYear' | 'noRealWorld'
export type ParseResult = { vehicle: ObfcmVehicle } | { skip: SkipReason; mh?: string }

/**
 * One CSV row (already split) to a cleaned vehicle. A gap to the official figure outside the plausible window (-30..+150 %) is
 * sensor or data noise and is left out of the gap statistics only: the vehicle's own fuel figures stay (they have their own
 * bounds). A plug-in hybrid never gets a gap: its official WLTP figure assumes a utility factor, so +200 % is normal there and
 * trimming the window would only bias the percentile; the card shows its electric driving share instead.
 */
export function parseVehicle(f: readonly string[], idx: Record<ObfcmColumn, number>): ParseResult {
  const at = (c: ObfcmColumn): string | undefined => f[idx[c]]
  const mh = (at('EEA_Mh') ?? '').trim()
  const cn = at('EEA_Cn') ?? ''
  const make = resolveMake(mh, cn)
  if (!make) return { skip: 'unmapped', mh }
  const model = modelFor(make, cn)
  const mk = makeKey(make)
  const mdl = modelKey(model)
  if (!mk || !mdl) return { skip: 'noModel' }
  const powertrain = powertrainOf(at('EEA_Fm'))
  const fuelCategory = fuelCategoryOf(at('EEA_Ft'))
  if (!powertrain || !fuelCategory) return { skip: 'noFuel' }
  const year = Number(at('EEA_year'))
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) return { skip: 'noYear' }

  const rawGap = num(at('gap_percentage'))
  const gapOutlier = rawGap != null && powertrain !== 'phev' && !isPlausibleFuelRealGap(rawGap)
  const gap = powertrain === 'phev' || gapOutlier ? null : rawGap
  const rwL100 = within(num(at('RW_FC')), BOUNDS.l100)
  const rwCo2 = within(num(at('RW_CO2')), BOUNDS.co2)
  if (rwL100 == null && rwCo2 == null) return { skip: 'noRealWorld' }
  return {
    vehicle: {
      make,
      model,
      makeKey: mk,
      modelKey: mdl,
      year,
      fuelCategory,
      powertrain,
      rwL100,
      rwKwh100: powertrain === 'phev' ? within(num(at('RW_EC')), BOUNDS.kwh100) : null,
      rwCo2,
      officialL100: within(num(at('EEA_Fc')), BOUNDS.officialL100),
      officialCo2: within(num(at('EEA_Ewltp')), BOUNDS.officialCo2),
      gapPct: gap,
      gapOutlier,
      edsPct: powertrain === 'phev' ? within(num(at('RW_eds')), BOUNDS.eds) : null,
      cc: within(num(at('EEA_Ec')), BOUNDS.cc),
      kw: within(num(at('EEA_Ep')), BOUNDS.kw)
    }
  }
}

type Tally = Map<string, number>
const bump = (t: Tally, key: string): void => {
  t.set(key, (t.get(key) ?? 0) + 1)
}
const mostCommon = (t: Tally | undefined): string =>
  [...(t ?? [])].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? ''

const round = (v: number | null, digits: number): number | null => {
  if (v == null) return null
  const k = 10 ** digits
  return Math.round(v * k) / k
}
const sortedOf = (list: number[]): number[] => list.toSorted((a, b) => a - b)
const pct = (sorted: number[], p: number, digits: number): number | null => round(quantile(sorted, p), digits)

type Group = {
  makeKey: string
  modelKey: string
  year: number
  fuelCategory: FuelRealCategory
  powertrain: FuelRealPowertrain
  n: number
  rwL100: number[]
  rwKwh100: number[]
  rwCo2: number[]
  officialL100: number[]
  officialCo2: number[]
  gap: number[]
  eds: number[]
  cc: number[]
  kw: number[]
}

const push = (list: number[], v: number | null): void => {
  if (v != null) list.push(v)
}

/** Streaming aggregator: add vehicles one by one, `rows()` once at the end. Memory = the measures of the kept vehicles. */
export class ObfcmAggregator {
  private readonly groups = new Map<string, Group>()
  private readonly makeNames = new Map<string, Tally>()
  private readonly modelNames = new Map<string, Tally>()
  /** Vehicles added so far (before the small-group cut). */
  vehicles = 0
  /** Vehicles whose gap value was out of the window (see `parseVehicle`). */
  gapOutliers = 0

  add(v: ObfcmVehicle): void {
    this.vehicles++
    if (v.gapOutlier) this.gapOutliers++
    const gKey = `${v.makeKey}|${v.modelKey}|${v.year}|${v.fuelCategory}|${v.powertrain}`
    let g = this.groups.get(gKey)
    if (!g) {
      g = {
        makeKey: v.makeKey,
        modelKey: v.modelKey,
        year: v.year,
        fuelCategory: v.fuelCategory,
        powertrain: v.powertrain,
        n: 0,
        rwL100: [],
        rwKwh100: [],
        rwCo2: [],
        officialL100: [],
        officialCo2: [],
        gap: [],
        eds: [],
        cc: [],
        kw: []
      }
      this.groups.set(gKey, g)
    }
    g.n++
    push(g.rwL100, v.rwL100)
    push(g.rwKwh100, v.rwKwh100)
    push(g.rwCo2, v.rwCo2)
    push(g.officialL100, v.officialL100)
    push(g.officialCo2, v.officialCo2)
    push(g.gap, v.gapPct)
    push(g.eds, v.edsPct)
    push(g.cc, v.cc)
    push(g.kw, v.kw)

    const mk = this.makeNames.get(v.makeKey) ?? new Map()
    this.makeNames.set(v.makeKey, mk)
    bump(mk, v.make)
    const id = `${v.makeKey}|${v.modelKey}`
    const md = this.modelNames.get(id) ?? new Map()
    this.modelNames.set(id, md)
    bump(md, v.model)
  }

  /** Groups of at least `FUEL_REAL_MIN_N` vehicles; a percentile needs that many readings of its own measure. */
  rows(): FuelRealWorldInsert[] {
    const out: FuelRealWorldInsert[] = []
    for (const g of this.groups.values()) {
      if (g.n < FUEL_REAL_MIN_N) continue
      const enough = (list: number[]): number[] => (list.length >= FUEL_REAL_MIN_N ? sortedOf(list) : [])
      const l100 = enough(g.rwL100)
      const gap = enough(g.gap)
      const p50 = (list: number[], digits: number): number | null => (list.length > 0 ? pct(list, 0.5, digits) : null)
      out.push({
        make: mostCommon(this.makeNames.get(g.makeKey)),
        model: mostCommon(this.modelNames.get(`${g.makeKey}|${g.modelKey}`)),
        makeKey: g.makeKey,
        modelKey: g.modelKey,
        modelYear: g.year,
        fuelCategory: g.fuelCategory,
        powertrain: g.powertrain,
        n: g.n,
        rwL100P25: l100.length > 0 ? pct(l100, 0.25, 2) : null,
        rwL100P50: p50(l100, 2),
        rwL100P75: l100.length > 0 ? pct(l100, 0.75, 2) : null,
        rwKwh100P50: p50(enough(g.rwKwh100), 1),
        rwCo2P50: p50(enough(g.rwCo2), 1),
        officialL100P50: p50(enough(g.officialL100), 2),
        officialCo2P50: p50(enough(g.officialCo2), 1),
        gapPctP25: gap.length > 0 ? pct(gap, 0.25, 1) : null,
        gapPctP50: p50(gap, 1),
        gapPctP75: gap.length > 0 ? pct(gap, 0.75, 1) : null,
        edsPctP50: p50(enough(g.eds), 1),
        ccMedian: p50(enough(g.cc), 0),
        kwMedian: p50(enough(g.kw), 0)
      })
    }
    return out.sort(
      (a, b) =>
        a.makeKey.localeCompare(b.makeKey) ||
        a.modelKey.localeCompare(b.modelKey) ||
        a.modelYear - b.modelYear ||
        a.fuelCategory.localeCompare(b.fuelCategory) ||
        a.powertrain.localeCompare(b.powertrain)
    )
  }
}

import { FI_MAX_KM, FI_MIN_KM_N, FI_MIN_N, makeKey, modelKey } from '@carplates/shared'
import type { FiTally, FiVehicleStatsInsert } from '@carplates/db'

/** Traficom `ajoneuvoluokka`: M1 passenger cars and M1G off-road passenger cars. N1 vans may follow later. */
export const SCOPE_CLASSES: ReadonlySet<string> = new Set(['M1', 'M1G'])

/** The catalog kind of every ingested row (`registry.vdb_models.kind`). */
export const KIND = 'car'

export const FUELS = ['petrol', 'diesel', 'electric', 'phev', 'hev', 'gas', 'hydrogen', 'other'] as const
export type FiFuel = (typeof FUELS)[number]

/** Columns the ingest reads (header names of the Traficom file; the order in the file does not matter). */
export const REQUIRED_COLUMNS = [
  'ajoneuvoluokka',
  'ensirekisterointipvm',
  'kayttoonottopvm',
  'vari',
  'korityyppi',
  'istumapaikkojenLkm',
  'omamassa',
  'ajonKokPituus',
  'ajonLeveys',
  'ajonKorkeus',
  'kayttovoima',
  'iskutilavuus',
  'suurinNettoteho',
  'sahkohybridi',
  'sahkohybridinluokka',
  'merkkiSelvakielinen',
  'vaihteisto',
  'kaupallinenNimi',
  'NEDC_Co2',
  'WLTP_Co2',
  'matkamittarilukema'
] as const
export type TraficomColumn = (typeof REQUIRED_COLUMNS)[number]

/** Plausibility windows, so one typo row (a 0 kg car, a 9 L Fiat Panda) cannot become a group's median. */
const BOUNDS = {
  kw: [1, 1500],
  cc: [50, 10_000],
  massKg: [300, 5000],
  lengthMm: [1500, 8000],
  widthMm: [1000, 3000],
  heightMm: [800, 3000],
  seats: [1, 9],
  co2: [1, 600]
} as const satisfies Record<string, readonly [number, number]>

const MIN_YEAR = 1950
const TOP_COLOURS = 6
const TOP_BODIES = 5
const TOP_GEARBOXES = 4

/** One passenger car, cleaned. Measures that are missing or out of bounds are null. */
export type FiCar = {
  make: string
  model: string
  makeKey: string
  modelKey: string
  year: number
  fuel: FiFuel
  km: number | null
  kw: number | null
  cc: number | null
  massKg: number | null
  seats: number | null
  lengthCm: number | null
  widthCm: number | null
  heightCm: number | null
  co2: number | null
  colour: string | null
  body: string | null
  gearbox: string | null
}

/** Header names to column positions; throws when a column the ingest needs is missing (the format changed). */
export function headerIndex(header: readonly string[]): Record<TraficomColumn, number> {
  const out = {} as Record<TraficomColumn, number>
  const missing: string[] = []
  for (const name of REQUIRED_COLUMNS) {
    const i = header.indexOf(name)
    if (i < 0) missing.push(name)
    else out[name] = i
  }
  if (missing.length > 0) throw new Error(`Traficom header lacks column(s): ${missing.join(', ')}`)
  return out
}

/** A decimal number ("12", "12.5" or "12,5"); null for blank, text or non-finite. */
export function num(raw: string | undefined): number | null {
  const s = raw?.trim().replace(',', '.')
  if (!s) return null
  const v = Number(s)
  return Number.isFinite(v) ? v : null
}

const within = (v: number | null, [lo, hi]: readonly [number, number]): number | null =>
  v != null && v >= lo && v <= hi ? v : null

/** Odometer at the last inspection: 0 < km <= `FI_MAX_KM`, anything else (zero, 1.28 billion) is dropped. */
export function odometerKm(raw: string | undefined): number | null {
  const v = num(raw)
  return v != null && v > 0 && v <= FI_MAX_KM ? Math.round(v) : null
}

/** "Volkswagen, VW" and "Volkswagen" are the same make: the text before the first comma, whitespace collapsed. */
export function makeText(raw: string | undefined): string {
  return (raw ?? '').split(',')[0]!.replace(/\s+/g, ' ').trim()
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/**
 * 15 % of the trade names start with the make ("NISSAN QASHQAI", "Toyota Corolla"): strip it so the key matches the
 * registry's model. Every spelling in the comma list counts ("VW GOLF"). "DS 3" keeps its "DS": a short make followed
 * by a bare number is the nameplate itself.
 */
export function stripMakeToken(name: string, rawMake: string): string {
  const clean = name.replace(/\s+/g, ' ').trim()
  for (const part of rawMake.split(',')) {
    const token = part.replace(/\s+/g, ' ').trim()
    if (!token) continue
    const m = new RegExp(String.raw`^${escapeRe(token)}(?:\s+|-)(?=\S)`, 'i').exec(clean)
    if (!m) continue
    const rest = clean.slice(m[0].length).trim()
    if (/^\d+$/.test(rest) && token.length <= 2) return clean
    return rest
  }
  return clean
}

/** Year of first use. `kayttoonottopvm` is yyyymmdd with a possibly zero month/day, so only the year is read. */
export function firstUseYear(
  kayttoonotto: string | undefined,
  ensirekisterointi: string | undefined,
  maxYear: number
): number | null {
  const fromUse = /^(\d{4})/.exec(kayttoonotto?.trim() ?? '')?.[1]
  const fromReg = /(\d{4})$/.exec(ensirekisterointi?.trim() ?? '')?.[1] // dd.mm.yyyy
  const year = Number(fromUse ?? fromReg)
  return Number.isInteger(year) && year >= MIN_YEAR && year <= maxYear ? year : null
}

/** `kayttovoima` code + the hybrid flag: plug-in = `sahkohybridinluokka` 01, other hybrids (class 02) are HEV/MHEV. */
export function fuelOf(
  kayttovoima: string | undefined,
  hybrid: string | undefined,
  hybridClass: string | undefined
): FiFuel {
  if (hybrid?.trim().toLowerCase() === 'true') {
    const cls = hybridClass?.trim()
    if (cls === '01') return 'phev'
    if (cls === '03' || cls === '04') return 'hydrogen'
    return 'hev'
  }
  switch (kayttovoima?.trim()) {
    case '01':
    case '40': // petrol / ethanol (flex fuel)
      return 'petrol'
    case '02':
      return 'diesel'
    case '04':
      return 'electric'
    case '05':
      return 'hydrogen'
    case '13':
    case '38': // CNG, petrol / CNG
      return 'gas'
    case '39': // petrol / electric, without the hybrid flag
      return 'hev'
    default:
      return 'other'
  }
}

const code = (raw: string | undefined): string | null => raw?.trim() || null
const cm = (mm: number | null): number | null => (mm == null ? null : mm / 10)

/** One CSV row (already split) to a cleaned car; null when it is out of scope or has no usable make, model or year. */
export function parseCar(f: readonly string[], idx: Record<TraficomColumn, number>, maxYear: number): FiCar | null {
  const at = (c: TraficomColumn): string | undefined => f[idx[c]]
  if (!SCOPE_CLASSES.has(at('ajoneuvoluokka')?.trim() ?? '')) return null

  const rawMake = at('merkkiSelvakielinen') ?? ''
  const make = makeText(rawMake)
  const model = stripMakeToken(at('kaupallinenNimi') ?? '', rawMake)
  const mk = makeKey(make)
  const mdl = modelKey(model)
  const year = firstUseYear(at('kayttoonottopvm'), at('ensirekisterointipvm'), maxYear)
  if (!mk || !mdl || year == null) return null

  const co2 = num(at('WLTP_Co2')) ?? num(at('NEDC_Co2'))
  return {
    make,
    model,
    makeKey: mk,
    modelKey: mdl,
    year,
    fuel: fuelOf(at('kayttovoima'), at('sahkohybridi'), at('sahkohybridinluokka')),
    km: odometerKm(at('matkamittarilukema')),
    kw: within(num(at('suurinNettoteho')), BOUNDS.kw),
    cc: within(num(at('iskutilavuus')), BOUNDS.cc),
    massKg: within(num(at('omamassa')), BOUNDS.massKg),
    seats: within(num(at('istumapaikkojenLkm')), BOUNDS.seats),
    lengthCm: cm(within(num(at('ajonKokPituus')), BOUNDS.lengthMm)),
    widthCm: cm(within(num(at('ajonLeveys')), BOUNDS.widthMm)),
    heightCm: cm(within(num(at('ajonKorkeus')), BOUNDS.heightMm)),
    co2: within(co2, BOUNDS.co2),
    colour: code(at('vari')),
    body: code(at('korityyppi')),
    gearbox: code(at('vaihteisto'))
  }
}

/** Linear-interpolated quantile of an ascending array (p in 0..1); null for an empty one. */
export function quantile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo)
}

const median = (values: number[]): number | null =>
  quantile(
    values.toSorted((a, b) => a - b),
    0.5
  )
const round1 = (v: number | null): number | null => (v == null ? null : Math.round(v * 10) / 10)

type Tally = Map<string, number>
const bump = (t: Tally, key: string | null): void => {
  if (key != null) t.set(key, (t.get(key) ?? 0) + 1)
}
const topPairs = (t: Tally, top: number): FiTally | null =>
  t.size === 0 ? null : [...t].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top)
const tallyN = (t: Tally): number | null => (t.size === 0 ? null : [...t.values()].reduce((a, b) => a + b, 0))

type Group = {
  makeKey: string
  modelKey: string
  year: number
  fuel: FiFuel
  n: number
  km: number[]
  kw: number[]
  cc: number[]
  massKg: number[]
  seats: number[]
  lengthCm: number[]
  widthCm: number[]
  heightCm: number[]
  co2: number[]
  colours: Tally
  bodies: Tally
  gearboxes: Tally
}

const push = (list: number[], v: number | null): void => {
  if (v != null) list.push(v)
}

/** Streaming aggregator: add cars one by one, `rows()` once at the end. Memory = the measures of the kept cars. */
export class FiAggregator {
  private readonly groups = new Map<string, Group>()
  /** Spelling counts per make key and per make/model key, to display the most common one. */
  private readonly makeNames = new Map<string, Tally>()
  private readonly modelNames = new Map<string, Tally>()
  /** Cars added so far (before the small-group cut). */
  cars = 0

  add(c: FiCar): void {
    this.cars++
    const gKey = `${c.makeKey}|${c.modelKey}|${c.year}|${c.fuel}`
    let g = this.groups.get(gKey)
    if (!g) {
      g = {
        makeKey: c.makeKey,
        modelKey: c.modelKey,
        year: c.year,
        fuel: c.fuel,
        n: 0,
        km: [],
        kw: [],
        cc: [],
        massKg: [],
        seats: [],
        lengthCm: [],
        widthCm: [],
        heightCm: [],
        co2: [],
        colours: new Map(),
        bodies: new Map(),
        gearboxes: new Map()
      }
      this.groups.set(gKey, g)
    }
    g.n++
    push(g.km, c.km)
    push(g.kw, c.kw)
    push(g.cc, c.cc)
    push(g.massKg, c.massKg)
    push(g.seats, c.seats)
    push(g.lengthCm, c.lengthCm)
    push(g.widthCm, c.widthCm)
    push(g.heightCm, c.heightCm)
    push(g.co2, c.co2)
    bump(g.colours, c.colour)
    bump(g.bodies, c.body)
    bump(g.gearboxes, c.gearbox)

    const mk = this.makeNames.get(c.makeKey) ?? new Map()
    this.makeNames.set(c.makeKey, mk)
    bump(mk, c.make)
    const modelId = `${c.makeKey}|${c.modelKey}`
    const md = this.modelNames.get(modelId) ?? new Map()
    this.modelNames.set(modelId, md)
    bump(md, c.model)
  }

  /** Groups of at least `FI_MIN_N` cars; odometer percentiles only from `FI_MIN_KM_N` readings. */
  rows(sourceDate: string): FiVehicleStatsInsert[] {
    const mostCommon = (t: Tally | undefined): string =>
      [...(t ?? [])].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? ''
    const out: FiVehicleStatsInsert[] = []
    for (const g of this.groups.values()) {
      if (g.n < FI_MIN_N) continue
      const sorted = [...g.km].sort((a, b) => a - b)
      const hasKm = sorted.length >= FI_MIN_KM_N
      const pct = (p: number): number | null => (hasKm ? Math.round(quantile(sorted, p)!) : null)
      out.push({
        kind: KIND,
        make: mostCommon(this.makeNames.get(g.makeKey)),
        model: mostCommon(this.modelNames.get(`${g.makeKey}|${g.modelKey}`)),
        makeKey: g.makeKey,
        modelKey: g.modelKey,
        firstUseYear: g.year,
        fuel: g.fuel,
        n: g.n,
        kmN: sorted.length,
        kmP25: pct(0.25),
        kmP50: pct(0.5),
        kmP75: pct(0.75),
        powerKwMedian: round1(median(g.kw)),
        powerKwN: g.kw.length || null,
        displacementCcMedian: round1(median(g.cc)),
        displacementCcN: g.cc.length || null,
        massKgMedian: round1(median(g.massKg)),
        seatsMedian: round1(median(g.seats)),
        lengthCmMedian: round1(median(g.lengthCm)),
        lengthCmN: g.lengthCm.length || null,
        widthCmMedian: round1(median(g.widthCm)),
        widthCmN: g.widthCm.length || null,
        heightCmMedian: round1(median(g.heightCm)),
        heightCmN: g.heightCm.length || null,
        co2GKmMedian: round1(median(g.co2)),
        co2N: g.co2.length || null,
        colours: topPairs(g.colours, TOP_COLOURS),
        coloursN: tallyN(g.colours),
        bodyTypes: topPairs(g.bodies, TOP_BODIES),
        bodyTypesN: tallyN(g.bodies),
        gearboxes: topPairs(g.gearboxes, TOP_GEARBOXES),
        gearboxesN: tallyN(g.gearboxes),
        sourceDate
      })
    }
    return out.sort(
      (a, b) =>
        a.makeKey.localeCompare(b.makeKey) ||
        a.modelKey.localeCompare(b.modelKey) ||
        a.firstUseYear - b.firstUseYear ||
        a.fuel.localeCompare(b.fuel)
    )
  }
}

/** `tieliikenteen_avoindata_30_09_2026.csv` -> `2026-09-30`; null when the name carries no date. */
export function sourceDateFromName(fileName: string): string | null {
  const m = /(\d{2})_(\d{2})_(\d{4})/.exec(fileName)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

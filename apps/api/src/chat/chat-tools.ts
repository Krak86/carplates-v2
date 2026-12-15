import { HttpException, Inject, Injectable } from '@nestjs/common'
import { z } from 'zod'
import { formatCompareRef, isUaPlate, isVin, normalizePlate, slugify } from '@carplates/shared'
import type { ChatSource, CompareRef, PlateHistoryResponse, Registration, StatsFieldDimension } from '@carplates/shared'

import { AuctionsStatsService } from '../auctions/auctions-stats.service.js'
import { RealWorldStatsService } from '../fuel/real-world-stats.service.js'
import { PlateService } from '../plate/plate.service.js'
import { StatsService } from '../stats/stats.service.js'
import { VinService } from '../vin/vin.service.js'

/** The model's view of one tool: JSON-schema parameters (Gemini `parametersJsonSchema`) and a short description. */
export type ChatToolDeclaration = { name: string; description: string; parametersJsonSchema: Record<string, unknown> }

/** `data` goes back to the model; `source` (an internal link) becomes a chip under the answer. */
export type ChatToolResult = { data: unknown; source?: ChatSource }

export const CHAT_TOOL_TIMEOUT_MS = 8000
const ROWS = 10
const HISTORY_ROWS = 15

export const STATS_TOP_DIMENSIONS = ['brand', 'model', 'color', 'region', 'fuel', 'year', 'body', 'kind'] as const
type StatsTopDimension = (typeof STATS_TOP_DIMENSIONS)[number]
export const AUCTION_TOP_DIMENSIONS = ['make', 'region', 'year', 'month'] as const

const plateArgs = z.object({ plate: z.string().min(1).max(20) })
const vinArgs = z.object({ vin: z.string().min(1).max(30) })
const statsArgs = z.object({
  dimension: z.enum(STATS_TOP_DIMENSIONS),
  region: z.string().min(1).max(60).optional()
})
const auctionArgs = z.object({ dimension: z.enum(AUCTION_TOP_DIMENSIONS) })
const realFuelArgs = z.object({ make: z.string().min(1).max(40), model: z.string().min(1).max(60) })
const compareSlot = z
  .object({
    plate: z.string().max(20).optional(),
    vin: z.string().max(30).optional(),
    make: z.string().max(40).optional(),
    model: z.string().max(60).optional(),
    year: z.number().int().min(1900).max(2100).optional()
  })
  .nullish()
const compareArgs = z.object({ a: compareSlot, b: compareSlot })
type CompareSlot = z.infer<typeof compareSlot>

/** A slot the model described, as a `/compare` ref; null when it is too vague (a model needs make, model and year). */
function compareRef(slot: CompareSlot): CompareRef | null {
  if (!slot) return null
  const plate = slot.plate ? normalizePlate(slot.plate) : ''
  if (isUaPlate(plate)) return { kind: 'plate', plate }
  const vin = slot.vin?.trim().toUpperCase() ?? ''
  if (isVin(vin)) return { kind: 'vin', vin }
  const make = slugify(slot.make ?? '')
  const model = slugify(slot.model ?? '')
  if (make && model && slot.year) return { kind: 'model', make, model, year: slot.year, fuel: null }
  return null
}

export const CHAT_TOOL_DECLARATIONS: ChatToolDeclaration[] = [
  {
    name: 'lookup_plate',
    description:
      'Current registration of a Ukrainian licence plate from the open state registry: make, model, year, colour, fuel, region, last operation, number of owners.',
    parametersJsonSchema: {
      type: 'object',
      properties: { plate: { type: 'string', description: 'Plate as the user wrote it, e.g. AA1234BB' } },
      required: ['plate']
    }
  },
  {
    name: 'plate_history',
    description: `Registration history of a plate, newest first (at most ${HISTORY_ROWS} operations): date, operation, make, model, year.`,
    parametersJsonSchema: {
      type: 'object',
      properties: { plate: { type: 'string', description: 'Plate as the user wrote it' } },
      required: ['plate']
    }
  },
  {
    name: 'decode_vin',
    description: 'Decodes a 17-character VIN (NHTSA) and adds our registry data for it when we have any.',
    parametersJsonSchema: {
      type: 'object',
      properties: { vin: { type: 'string', description: '17-character VIN' } },
      required: ['vin']
    }
  },
  {
    name: 'stats_top',
    description: `Top ${ROWS} of the Ukrainian vehicle registry by number of distinct plates, for one dimension. With dimension "brand" and a region name it gives the top brands of that region.`,
    parametersJsonSchema: {
      type: 'object',
      properties: {
        dimension: { type: 'string', enum: [...STATS_TOP_DIMENSIONS] },
        region: { type: 'string', description: 'Region name, only with dimension "brand"' }
      },
      required: ['dimension']
    }
  },
  {
    name: 'auction_top',
    description: `Top ${ROWS} of the Ukrainian state auction lots (Setam and Prozorro) by lot count, with sold lots and median sale price in UAH.`,
    parametersJsonSchema: {
      type: 'object',
      properties: { dimension: { type: 'string', enum: [...AUCTION_TOP_DIMENSIONS] } },
      required: ['dimension']
    }
  },
  {
    name: 'real_world_fuel',
    description:
      'Real-world fuel consumption of a car model from EU on-board meters (OBFCM, 2021-2023 cars), per registration year: real l/100 km (kWh/100 km), the official figure, the gap in percent and the number of cars. Plug-in hybrids carry the electric share instead of a gap. Give the make and model in Latin letters, e.g. Toyota, Corolla.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        make: { type: 'string', description: 'e.g. Toyota' },
        model: { type: 'string', description: 'e.g. Corolla' }
      },
      required: ['make', 'model']
    }
  },
  {
    name: 'compare_cars',
    description:
      'Side-by-side comparison page of two vehicles on carsua (/compare). Call it when the user wants to compare cars. Give each car as a plate, a VIN, or make + model + year (Latin make and model names, e.g. Kia, Sportage; the year is required for a model). Omit a car you cannot describe: the user then picks it on the page.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        a: { $ref: '#/$defs/slot' },
        b: { $ref: '#/$defs/slot' }
      },
      $defs: {
        slot: {
          type: 'object',
          properties: {
            plate: { type: 'string' },
            vin: { type: 'string' },
            make: { type: 'string', description: 'e.g. Kia' },
            model: { type: 'string', description: 'e.g. Sportage' },
            year: { type: 'integer', description: 'Model year, required with make and model' }
          }
        }
      }
    }
  }
]

/** Only the fields the model needs (no owner type, address or department): keeps the prompt small and the data minimal. */
function compactRegistration(r: Registration): Record<string, unknown> {
  return {
    plate: r.plate,
    vin: r.vin,
    brand: r.brand,
    model: r.model,
    year: r.makeYear,
    color: r.color,
    kind: r.kind,
    body: r.body,
    fuel: r.fuel,
    engineCc: r.capacity,
    powerKw: r.powerKwt,
    date: r.dReg,
    operation: r.operName
  }
}

const plateSource = (plate: string): ChatSource => ({ title: plate, url: `/${encodeURIComponent(plate)}` })

function compactHistory(history: PlateHistoryResponse): Record<string, unknown> {
  const actions = history.actions.slice(0, HISTORY_ROWS)
  return {
    plate: history.plate,
    region: history.region,
    total: history.actions.length,
    shown: actions.length,
    actions: actions.map(a => ({
      date: a.dReg,
      operation: a.operName,
      brand: a.brand,
      model: a.model,
      year: a.makeYear
    }))
  }
}

const notFound = { error: 'not_found' }

/** A 404 / 400 from a wrapped service is an answer for the model ("no such plate"), anything else is a real failure. */
async function orNotFound<T>(run: () => Promise<T>, map: (value: T) => ChatToolResult): Promise<ChatToolResult> {
  try {
    return map(await run())
  } catch (error) {
    if (error instanceof HttpException && error.getStatus() < 500) return { data: notFound }
    throw error
  }
}

function withTimeout<T>(run: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('tool timeout')), ms)
  })
  return Promise.race([run, timeout]).finally(() => clearTimeout(timer))
}

/** The chat's tools: each wraps an existing service (so it reuses the stats page's rollups and caches) and returns at most ~10-20 rows. */
@Injectable()
export class ChatTools {
  /** Overridable in tests. */
  timeoutMs = CHAT_TOOL_TIMEOUT_MS

  constructor(
    @Inject(PlateService) private readonly plates: PlateService,
    @Inject(VinService) private readonly vins: VinService,
    @Inject(StatsService) private readonly stats: StatsService,
    @Inject(AuctionsStatsService) private readonly auctions: AuctionsStatsService,
    @Inject(RealWorldStatsService) private readonly realWorld: RealWorldStatsService
  ) {}

  readonly declarations = CHAT_TOOL_DECLARATIONS

  /** Never throws for bad arguments or unknown names: the model gets `{ error }` and can recover. Real failures (timeout, DB) throw. */
  async run(name: string, args: unknown): Promise<ChatToolResult> {
    return withTimeout(this.dispatch(name, args), this.timeoutMs)
  }

  private async dispatch(name: string, args: unknown): Promise<ChatToolResult> {
    switch (name) {
      case 'lookup_plate':
        return this.lookupPlate(args)
      case 'plate_history':
        return this.plateHistory(args)
      case 'decode_vin':
        return this.decodeVin(args)
      case 'stats_top':
        return this.statsTop(args)
      case 'auction_top':
        return this.auctionTop(args)
      case 'real_world_fuel':
        return this.realWorldFuel(args)
      case 'compare_cars':
        return this.compareCars(args)
      default:
        return { data: { error: 'unknown_tool' } }
    }
  }

  private async lookupPlate(args: unknown): Promise<ChatToolResult> {
    const parsed = plateArgs.safeParse(args)
    const plate = parsed.success ? normalizePlate(parsed.data.plate) : ''
    if (!isUaPlate(plate)) return { data: { error: 'invalid_plate' } }
    return orNotFound(
      () => this.plates.lookup(plate),
      r => ({
        data: {
          ...compactRegistration(r.current),
          region: r.region,
          historyCount: r.historyCount,
          ownersCount: r.ownersCount,
          everImported: r.everImported ?? false
        },
        source: plateSource(r.plate)
      })
    )
  }

  private async plateHistory(args: unknown): Promise<ChatToolResult> {
    const parsed = plateArgs.safeParse(args)
    const plate = parsed.success ? normalizePlate(parsed.data.plate) : ''
    if (!isUaPlate(plate)) return { data: { error: 'invalid_plate' } }
    return orNotFound(
      () => this.plates.history(plate),
      h => ({ data: compactHistory(h), source: plateSource(h.plate) })
    )
  }

  private async decodeVin(args: unknown): Promise<ChatToolResult> {
    const parsed = vinArgs.safeParse(args)
    const vin = parsed.success ? parsed.data.vin.trim().toUpperCase() : ''
    if (!isVin(vin)) return { data: { error: 'invalid_vin' } }
    return orNotFound(
      () => this.vins.decode(vin),
      r => ({
        data: {
          vin: r.vin,
          decoded: r.results.slice(0, 30),
          registry: r.registry
            ? {
                plate: r.registry.plate,
                total: r.registry.actions.length,
                actions: r.registry.actions.slice(0, HISTORY_ROWS).map(a => ({
                  date: a.dReg,
                  operation: a.operName,
                  brand: a.brand,
                  model: a.model,
                  year: a.makeYear
                }))
              }
            : null
        },
        source: { title: r.vin, url: `/${r.vin}` }
      })
    )
  }

  private async realWorldFuel(args: unknown): Promise<ChatToolResult> {
    const parsed = realFuelArgs.safeParse(args)
    if (!parsed.success) return { data: { error: 'invalid_arguments' } }
    const { make, model } = parsed.data
    const found = await this.realWorld.years(make, model)
    if (found.rows.length === 0) return { data: notFound }
    const rows = found.rows.slice(0, 12).map(r => ({
      year: r.year,
      fuel: r.fuelCategory,
      cars: r.n,
      realL100: r.rwL100P50,
      realKwh100: r.rwKwh100P50,
      officialL100: r.officialL100P50,
      gapPercent: r.gapPctP50,
      electricSharePercent: r.edsPctP50
    }))
    return {
      data: { make: found.make, model: found.model, source: 'EU Commission OBFCM', rows },
      source: { title: `${found.make} ${found.model}`, url: `/cars/${slugify(found.make)}/${slugify(found.model)}` }
    }
  }

  private async statsTop(args: unknown): Promise<ChatToolResult> {
    const parsed = statsArgs.safeParse(args)
    if (!parsed.success) return { data: { error: 'invalid_arguments' } }
    const { dimension, region } = parsed.data
    const source: ChatSource = { title: 'Statistics', url: '/stats' }
    if (dimension === 'brand' && region) return { data: await this.regionBrands(region), source }
    return { data: { dimension, unit: 'distinct plates', rows: await this.topRows(dimension) }, source }
  }

  private async regionBrands(region: string): Promise<unknown> {
    const { regions } = await this.stats.regionBrands()
    const wanted = region.trim().toLowerCase()
    const found = regions.find(r => r.region.toLowerCase().includes(wanted))
    if (!found) return notFound
    return {
      region: found.region,
      fleet: found.fleet,
      unit: 'passenger cars',
      rows: found.brands.slice(0, ROWS).map(b => ({ value: b.brand, count: b.n }))
    }
  }

  private async topRows(dimension: StatsTopDimension): Promise<{ value: string | null; plates: number }[]> {
    if (dimension === 'fuel' || dimension === 'year' || dimension === 'body' || dimension === 'kind') {
      const rows = await this.stats.field(dimension satisfies StatsFieldDimension)
      return rows
        .filter(r => r.value !== null)
        .sort((a, b) => b.distinctPlates - a.distinctPlates)
        .slice(0, ROWS)
        .map(r => ({ value: r.value, plates: r.distinctPlates }))
    }
    const top = await this.stats.top()
    switch (dimension) {
      case 'brand':
        return top.byBrand.map(r => ({ value: r.value, plates: r.distinctPlates }))
      case 'color':
        return top.byColor.map(r => ({ value: r.value, plates: r.distinctPlates }))
      case 'region':
        return top.byRegion.map(r => ({ value: r.region, plates: r.distinctPlates }))
      case 'model':
        return top.topModels.map(r => ({ value: `${r.brand} ${r.model}`, plates: r.distinctPlates }))
    }
  }

  private async compareCars(args: unknown): Promise<ChatToolResult> {
    const parsed = compareArgs.safeParse(args)
    if (!parsed.success) return { data: { error: 'invalid_arguments' } }
    const refs = [compareRef(parsed.data.a), compareRef(parsed.data.b)]
    const params = new URLSearchParams()
    if (refs[0]) params.set('a', formatCompareRef(refs[0]))
    if (refs[1]) params.set('b', formatCompareRef(refs[1]))
    // Same readable separators as the web's `compareHref`.
    const query = params.toString().replace(/%3A/gi, ':').replace(/%2F/gi, '/')
    const filled = refs.filter(Boolean).length
    return {
      data: {
        page: '/compare',
        carsPreloaded: filled,
        note:
          filled === 2
            ? 'The page opens with both cars filled in.'
            : 'The page opens with an empty slot: tell the user they can pick the car there (add a year to preload a model).'
      },
      source: { title: 'Compare cars', url: query ? `/compare?${query}` : '/compare' }
    }
  }

  private async auctionTop(args: unknown): Promise<ChatToolResult> {
    const parsed = auctionArgs.safeParse(args)
    if (!parsed.success) return { data: { error: 'invalid_arguments' } }
    const stats = await this.auctions.stats()
    const rows = {
      make: stats.byMake,
      region: stats.byRegion,
      year: stats.byYear,
      month: stats.byMonth
    }[parsed.data.dimension]
    return {
      data: {
        dimension: parsed.data.dimension,
        asOf: stats.checkedAt,
        summary: { lots: stats.summary.lots, sold: stats.summary.sold, medianSaleUah: stats.summary.medianSale },
        rows: [...rows]
          .sort((a, b) => b.lots - a.lots)
          .slice(0, ROWS)
          .map(r => ({ value: r.label, lots: r.lots, sold: r.sold, medianSaleUah: r.medianSale }))
      },
      source: { title: 'Auctions', url: '/auctions' }
    }
  }
}

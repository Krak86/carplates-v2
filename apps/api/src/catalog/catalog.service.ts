import { Inject, Injectable, Logger } from '@nestjs/common'
import { brandPronunciation, catalogAlias, catalogMake, catalogModel, catalogYearStats } from '@carplates/db'
import {
  CATALOG_TOP_MODELS,
  brandSlug,
  catalogSlugs,
  catalogStatsSchema,
  catalogYearStatsSchema,
  modelKey,
  upfitterBase
} from '@carplates/shared'
import type {
  CatalogLookup,
  CatalogMake,
  CatalogMakeSummary,
  CatalogModel,
  CatalogSibling,
  CatalogYearStats
} from '@carplates/shared'
import { and, eq } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'

/** The taxonomy is a few thousand rows; re-read it this often so a monthly `db:refresh-catalog` shows up without a restart. */
const RELOAD_MS = 60 * 60 * 1000
/** An empty first load (the build has not run yet) is retried this soon instead of after an hour. */
const EMPTY_RELOAD_MS = 60 * 1000
const SIBLINGS = 12

type Snapshot = {
  at: number
  models: Map<string, CatalogModel>
  /** Indexable `[make, model]` pairs, biggest model first. */
  indexable: [string, string][]
  /** Raw registry (brand, model) spelling -> the page it folds into (only pairs whose page exists). */
  aliases: Map<string, [string, string]>
  /** Every make, biggest first. */
  makes: CatalogMakeSummary[]
  makeDetails: Map<string, CatalogMake>
  /** Make slugs that have pronunciation rows. */
  pronounced: Set<string>
}

const aliasKey = (brand: string, model: string): string => `${brand.trim().toLowerCase()}|${model.trim().toLowerCase()}`

/** Known models in the `makeKey|modelKey` form `catalogSlugs` folds against. */
const knownOf = (models: ReadonlyMap<string, CatalogModel>): Set<string> =>
  new Set([...models.values()].map(m => `${m.make.replace(/[^a-z0-9]/g, '')}|${m.model}`))

/**
 * Sets `base` on every upfitter model (`sks/rds`): the base car's page and name, or null when the base has no page.
 * Other models keep it absent.
 */
export function attachBases(models: Map<string, CatalogModel>): void {
  const known = knownOf(models)
  for (const m of models.values()) {
    const hit = upfitterBase(m.topBrand, m.topModel)
    if (!hit) continue
    const slugs = catalogSlugs(hit.base.brand, hit.base.model, known)
    const page = slugs ? models.get(`${slugs.make}/${slugs.model}`) : undefined
    m.base = page ? { make: page.make, model: page.model, name: `${page.makeName} ${page.modelName}`.trim() } : null
  }
}

/**
 * Model catalog read model: `catalog_model` rows kept in process memory (no per-request query, no Redis hop), reloaded
 * hourly. Crawlers hit these pages for weeks; the edge cache absorbs most of them, memory answers the rest.
 */
@Injectable()
export class CatalogService {
  private readonly log = new Logger(CatalogService.name)
  private snapshot: Snapshot | null = null
  private loading: Promise<Snapshot> | null = null

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async get(make: string, model: string): Promise<CatalogModel | null> {
    return (await this.load()).models.get(`${make}/${model}`) ?? null
  }

  /**
   * The per-year breakdown of a model (generation stats), read on demand: ~10 KB a model, too much to keep for every page in
   * memory. An empty one when the model has a page but the build predates `catalog_year_stats`; null when it has no page.
   */
  async byYear(make: string, model: string): Promise<CatalogYearStats | null> {
    if (!(await this.load()).models.has(`${make}/${model}`)) return null
    const [row] = await this.dbService.db
      .select({ byYear: catalogYearStats.byYear })
      .from(catalogYearStats)
      .where(and(eq(catalogYearStats.makeSlug, make), eq(catalogYearStats.modelSlug, model)))
    // The column holds the whole `{ byYear: { <year>: ... } }` object (see `catalog-build.ts`), not just the inner map.
    const parsed = catalogYearStatsSchema.safeParse(row?.byYear)
    return parsed.success ? parsed.data : { byYear: {} }
  }

  /**
   * The page a brand + model spelling belongs to: the registry alias first (plate cards send the raw registry values),
   * else the plain slugs (a VIN decode says `BMW` / `X5`). Null when no page exists, so the web links only to real pages.
   */
  async lookup(brand: string, model: string): Promise<CatalogLookup> {
    const { aliases, models, pronounced } = await this.load()
    const hit = aliases.get(aliasKey(brand, model))
    const make = hit?.[0] ?? brandSlug(brand)
    const pronounce = make && pronounced.has(make) ? make : null
    if (hit) return { page: { make: hit[0], model: hit[1] }, pronounce }
    const slug = modelKey(model)
    return make && slug && models.has(`${make}/${slug}`)
      ? { page: { make, model: slug }, pronounce }
      : { page: null, pronounce }
  }

  /** The `/cars` index. */
  async makes(): Promise<CatalogMakeSummary[]> {
    return (await this.load()).makes
  }

  /** One make with all its model pages (`/cars/:make`), or null. */
  async make(slug: string): Promise<CatalogMake | null> {
    return (await this.load()).makeDetails.get(slug) ?? null
  }

  /** Indexable catalog pages for the sitemap, biggest first. */
  async indexable(): Promise<[string, string][]> {
    return (await this.load()).indexable
  }

  /** Makes with at least one indexable model, for the sitemap. */
  async indexableMakes(): Promise<string[]> {
    return (await this.load()).makes.filter(m => m.indexable).map(m => m.make)
  }

  private async load(): Promise<Snapshot> {
    if (
      this.snapshot &&
      Date.now() - this.snapshot.at < (this.snapshot.models.size > 0 ? RELOAD_MS : EMPTY_RELOAD_MS)
    ) {
      return this.snapshot
    }
    this.loading ??= this.read()
      .then(s => (this.snapshot = s))
      .catch((err: unknown) => {
        // A failed reload keeps serving the previous snapshot; a cold start with no snapshot has nothing to serve.
        this.log.error(`catalog reload failed: ${String(err)}`)
        if (this.snapshot) return this.snapshot
        throw err
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  private async read(): Promise<Snapshot> {
    const rows = await this.dbService.db.select().from(catalogModel)
    const byMake = new Map<string, CatalogSibling[]>()
    for (const r of rows) {
      const list = byMake.get(r.makeSlug) ?? []
      list.push({ model: r.modelSlug, modelName: r.modelName, n: r.n })
      byMake.set(r.makeSlug, list)
    }
    for (const list of byMake.values()) list.sort((a, b) => b.n - a.n)

    const models = new Map<string, CatalogModel>()
    for (const r of rows) {
      const stats = catalogStatsSchema.safeParse(r.stats)
      if (!stats.success) continue
      models.set(`${r.makeSlug}/${r.modelSlug}`, {
        make: r.makeSlug,
        model: r.modelSlug,
        makeName: r.makeName,
        modelName: r.modelName,
        n: r.n,
        yearMin: r.yearMin,
        yearMax: r.yearMax,
        topBrand: r.topRawBrand,
        topModel: r.topRawModel,
        kind: r.kindGroup,
        indexable: r.indexable,
        stats: stats.data,
        siblings: (byMake.get(r.makeSlug) ?? []).filter(s => s.model !== r.modelSlug).slice(0, SIBLINGS)
      })
    }
    attachBases(models)
    const indexable = rows
      .filter(r => r.indexable && models.has(`${r.makeSlug}/${r.modelSlug}`))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, CATALOG_TOP_MODELS)
      .map((r): [string, string] => [r.makeSlug, r.modelSlug])
    const aliases = new Map<string, [string, string]>()
    for (const a of await this.dbService.db.select().from(catalogAlias)) {
      if (models.has(`${a.makeSlug}/${a.modelSlug}`)) aliases.set(aliasKey(a.brand, a.model), [a.makeSlug, a.modelSlug])
    }
    const pronounced = new Set(
      (await this.dbService.db.selectDistinct({ slug: brandPronunciation.brandSlug }).from(brandPronunciation)).map(
        r => r.slug
      )
    )
    const { makes, makeDetails } = this.buildMakes(
      await this.dbService.db.select().from(catalogMake),
      rows.filter(r => models.has(`${r.makeSlug}/${r.modelSlug}`)),
      pronounced
    )
    return { at: Date.now(), models, indexable, aliases, makes, makeDetails, pronounced }
  }

  /** The make rollups (`catalog_make`) joined with their model rows, both biggest first. */
  private buildMakes(
    makeRows: (typeof catalogMake.$inferSelect)[],
    modelRows: (typeof catalogModel.$inferSelect)[],
    pronounced: ReadonlySet<string>
  ): Pick<Snapshot, 'makes' | 'makeDetails'> {
    const byMake = new Map<string, (typeof catalogModel.$inferSelect)[]>()
    for (const r of modelRows) byMake.set(r.makeSlug, [...(byMake.get(r.makeSlug) ?? []), r])
    const makeDetails = new Map<string, CatalogMake>()
    for (const m of makeRows) {
      const list = (byMake.get(m.makeSlug) ?? []).sort((a, b) => b.n - a.n)
      if (!list[0]) continue
      makeDetails.set(m.makeSlug, {
        make: m.makeSlug,
        makeName: m.makeName,
        n: m.n,
        modelCount: m.models,
        topBrand: list[0].topRawBrand,
        indexable: list.some(r => r.indexable),
        hasPronunciation: pronounced.has(m.makeSlug),
        models: list.map(r => ({
          model: r.modelSlug,
          modelName: r.modelName,
          n: r.n,
          yearMin: r.yearMin,
          yearMax: r.yearMax
        }))
      })
    }
    const makes = [...makeDetails.values()]
      .sort((a, b) => b.n - a.n)
      .map(({ models: _models, ...summary }): CatalogMakeSummary => summary)
    return { makes, makeDetails }
  }
}

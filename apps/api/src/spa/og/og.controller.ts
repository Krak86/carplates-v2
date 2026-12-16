import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { Controller, Get, Inject, NotFoundException, Param, Query, Res, UseGuards } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply } from 'fastify'

import { AppThrottlerGuard } from '../../common/app-throttler.guard.js'
import { AlarmService } from '../../alarm/alarm.service.js'
import { LossesService } from '../../losses/losses.service.js'
import { catalogMakePageText, catalogPageText } from '../../catalog/catalog-text.js'
import { CatalogService } from '../../catalog/catalog.service.js'
import { loadEnv } from '../../env.js'
import type { OblastPath } from './alarm-card.js'
import { buildAlarmMapCardSvg, buildLossesCardSvg, projectOblasts, readGeoJson } from './alarm-card.js'
import { ComparePreviewService } from '../compare-preview.js'
import { Lru } from '../lru.js'
import { buildCardSvg, buildPageCardSvg, readLogo, renderPng } from './og-card.js'
import { catalogMakeOfCard, catalogSlugsOfCard, pagePathForSlug, shareAliasOfCard } from './page-card.js'
import { PreviewService } from '../preview.service.js'
import { SHARE_ALIAS_PAGES, STATIC_PAGES, TAGLINE, resolveLang, type Lang } from '../spa-text.js'

// Where the web app's static assets (fonts, brand logos) live: the built dist in production,
// the Vite public dir in dev (WEB_DIST_DIR unset).
const DEV_PUBLIC_DIR = resolve(import.meta.dirname, '../../../../web/public')

const PNG_CACHE_MAX = 300
const CACHE_OK = 'public, max-age=86400'
/** Live cards (alert map, daily figures): a few minutes at the edge, not a day. */
const CACHE_LIVE = 'public, max-age=300'
const CACHE_FALLBACK = 'public, max-age=300'

/**
 * `GET /og/:key.png` — 1200×630 link-preview card for a plate or VIN (`default` = generic site card).
 * Rendered on demand and kept in an in-memory LRU; only crawlers/unfurlers ever request it, once per shared link.
 */
@ApiExcludeController()
@Controller('og')
@UseGuards(AppThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class OgController {
  private readonly env = loadEnv()
  private readonly assetsDir = this.env.WEB_DIST_DIR ? resolve(this.env.WEB_DIST_DIR) : DEV_PUBLIC_DIR
  private fontFilesFound: string[] = []
  private oblastPaths: OblastPath[] | null = null
  private readonly pngCache = new Lru<Buffer>(PNG_CACHE_MAX)

  constructor(
    @Inject(PreviewService) private readonly previews: PreviewService,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(ComparePreviewService) private readonly compare: ComparePreviewService,
    @Inject(AlarmService) private readonly alarms: AlarmService,
    @Inject(LossesService) private readonly losses: LossesService
  ) {}

  /** `GET /og/page/:slug.png` - share card of a static page (title + description); an unknown slug is a 404. */
  @Get('page/:file')
  async pageCard(
    @Param('file') file: string,
    @Query('lang') langParam: string | undefined,
    @Res() reply: FastifyReply
  ): Promise<void> {
    const lang = resolveLang(langParam)
    const slug = file.replace(/\.png$/i, '')
    const catalogSlugs = catalogSlugsOfCard(slug)
    const model = catalogSlugs ? await this.catalog.get(catalogSlugs.make, catalogSlugs.model) : null
    const makeSlug = catalogMakeOfCard(slug)
    const make = makeSlug ? await this.catalog.make(makeSlug) : null
    const path = pagePathForSlug(slug)
    const alias = shareAliasOfCard(slug)
    const page = model
      ? catalogPageText(model, lang)
      : make
        ? catalogMakePageText(make, lang)
        : alias
          ? SHARE_ALIAS_PAGES[alias][lang]
          : path
            ? STATIC_PAGES[path]?.[lang]
            : undefined
    if (!page) throw new NotFoundException()

    const cacheKey = `page:${lang}:${slug}`
    const fontFiles = this.fontFiles()
    let png = this.pngCache.get(cacheKey)
    if (!png) {
      const siteIconPng = readLogo(join(this.assetsDir, 'brand-icon.png'))
      png = renderPng(buildPageCardSvg({ ...page, siteIconPng }), fontFiles)
      // Same rule as the plate cards: a card rendered without fonts has no text, so it is never cached.
      if (fontFiles.length > 0) this.pngCache.set(cacheKey, png)
    }
    reply
      .type('image/png')
      .header('cache-control', fontFiles.length > 0 ? CACHE_OK : CACHE_FALLBACK)
      .send(png)
  }

  /** `GET /og/compare.png?a=plate:BE6756HE&b=…` - share card of a comparison: both cars' names big, plates and years small. */
  @Get('compare.png')
  async compareCard(
    @Query('a') a: string | undefined,
    @Query('b') b: string | undefined,
    @Query('lang') langParam: string | undefined,
    @Res() reply: FastifyReply
  ): Promise<void> {
    const lang = resolveLang(langParam)
    const text = await this.compare.describe(a, b, lang)
    if (!text) throw new NotFoundException()

    const cacheKey = `compare:${lang}:${a}|${b}`
    const fontFiles = this.fontFiles()
    let png = this.pngCache.get(cacheKey)
    if (!png) {
      const siteIconPng = readLogo(join(this.assetsDir, 'brand-icon.png'))
      png = renderPng(buildPageCardSvg({ ...text.card, siteIconPng }), fontFiles)
      if (fontFiles.length > 0) this.pngCache.set(cacheKey, png)
    }
    reply
      .type('image/png')
      .header('cache-control', fontFiles.length > 0 ? CACHE_OK : CACHE_FALLBACK)
      .send(png)
  }

  /**
   * `GET /og/alarms.png` - share card of the live alert map. Fail closed: a stale or failed feed draws the grey base map with
   * "no data" (never a calm map) and is neither cached in memory nor kept at the edge for long. Short cache: it is live.
   */
  @Get('alarms.png')
  alarmsCard(@Query('lang') langParam: string | undefined, @Res() reply: FastifyReply): void {
    const lang = resolveLang(langParam)
    const alarms = this.currentAlarms()
    const fontFiles = this.fontFiles()
    const cacheKey = `alarms:${lang}:${alarms?.fetchedAt ?? 'none'}`
    let png = this.pngCache.get(cacheKey)
    if (!png) {
      this.oblastPaths ??= (() => {
        const geo = readGeoJson(join(this.assetsDir, 'ukraine-alarm-oblasts.geojson'))
        return geo ? projectOblasts(geo) : null
      })()
      if (!this.oblastPaths) throw new NotFoundException()
      const siteIconPng = readLogo(join(this.assetsDir, 'brand-icon.png'))
      png = renderPng(buildAlarmMapCardSvg({ paths: this.oblastPaths, alarms, lang, siteIconPng }), fontFiles)
      if (fontFiles.length > 0 && alarms) this.pngCache.set(cacheKey, png)
    }
    reply
      .type('image/png')
      .header('cache-control', fontFiles.length > 0 && alarms ? CACHE_LIVE : CACHE_FALLBACK)
      .send(png)
  }

  /** The live feed, or null when it is stale or down (the card then says "no data"). */
  private currentAlarms(): ReturnType<AlarmService['current']> | null {
    try {
      return this.alarms.current()
    } catch {
      return null
    }
  }

  /** `GET /og/losses.png` - share card of the war-loss figures (day count, years / months, headline counters); 404 while empty. */
  @Get('losses.png')
  async lossesCard(@Query('lang') langParam: string | undefined, @Res() reply: FastifyReply): Promise<void> {
    const lang = resolveLang(langParam)
    const data = await this.losses.latest()
    if (!data) throw new NotFoundException()
    const fontFiles = this.fontFiles()
    const cacheKey = `losses:${lang}:${data.date}`
    let png = this.pngCache.get(cacheKey)
    if (!png) {
      const siteIconPng = readLogo(join(this.assetsDir, 'brand-icon.png'))
      png = renderPng(buildLossesCardSvg({ data, lang, siteIconPng }), fontFiles)
      if (fontFiles.length > 0) this.pngCache.set(cacheKey, png)
    }
    reply
      .type('image/png')
      .header('cache-control', fontFiles.length > 0 ? CACHE_LIVE : CACHE_FALLBACK)
      .send(png)
  }

  @Get(':file')
  async card(
    @Param('file') file: string,
    @Query('lang') langParam: string | undefined,
    @Res() reply: FastifyReply
  ): Promise<void> {
    const lang = resolveLang(langParam)
    const key = decodeURIComponent(file).replace(/\.png$/i, '')
    const isDefault = key === 'default'
    const preview = isDefault ? null : await this.previews.describe(key, lang)

    const cacheKey = `${lang}:${preview ? preview.value : 'default'}`
    const fontFiles = this.fontFiles()
    let png = this.pngCache.get(cacheKey)
    if (!png) {
      png = renderPng(this.svgFor(preview, lang), fontFiles)
      // A card rendered without fonts has no text: never keep it in memory or let the edge cache it for a day.
      if (fontFiles.length > 0) this.pngCache.set(cacheKey, png)
    }
    reply
      .type('image/png')
      .header('cache-control', (preview || isDefault) && fontFiles.length > 0 ? CACHE_OK : CACHE_FALLBACK)
      .send(png)
  }

  /** Looked up on demand, not at boot: on a first deploy the api can start before the web build (`fonts/`) exists. */
  private fontFiles(): string[] {
    if (this.fontFilesFound.length === 0) {
      this.fontFilesFound = ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf']
        .map(f => join(this.assetsDir, 'fonts', f))
        .filter(existsSync)
    }
    return this.fontFilesFound
  }

  private svgFor(preview: Awaited<ReturnType<PreviewService['describe']>>, lang: Lang): string {
    const siteIconPng = readLogo(join(this.assetsDir, 'brand-icon.png'))
    if (!preview) {
      const [title, subtitle] = TAGLINE[lang]
      return buildCardSvg({ plate: null, title, subtitle, color: 'blue', siteIconPng })
    }
    const logoPng = preview.brandSlug ? readLogo(join(this.assetsDir, 'logos', `${preview.brandSlug}.png`)) : null
    const flagPng = preview.regionId ? readLogo(join(this.assetsDir, 'og-flags', `${preview.regionId}.png`)) : null
    return buildCardSvg({ ...preview.card, logoPng, flagPng, siteIconPng })
  }
}

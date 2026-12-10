import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join, normalize, resolve, sep } from 'node:path'

import { Controller, Get, Inject, NotFoundException, Req, Res } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import {
  CATALOG_INDEX_PATH,
  catalogMakePath,
  catalogPath,
  sectionAliasOfPath,
  sectionAliasPath,
  shareAliasOfPath,
  shareAliasPath,
  shareTokenSchema,
  type CatalogEmbed,
  type CatalogMake,
  type CatalogModel,
  commonsThumbUrl,
  HERO_THUMB_WIDTH
} from '@carplates/shared'
import type { FastifyReply, FastifyRequest } from 'fastify'

import {
  breadcrumbJsonLd,
  catalogCarJsonLd,
  catalogCrumbs,
  catalogIndexSeoBlock,
  catalogMakePageText,
  catalogMakeSeoBlock,
  catalogModelCrumbs,
  catalogPageText,
  catalogSeoBlock,
  injectRoot,
  renderCatalogData
} from '../catalog/catalog-text.js'
import { lossesPreviewText } from './og/alarm-card.js'
import { LossesService } from '../losses/losses.service.js'
import { WikiService } from '../wiki/wiki.service.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { loadEnv } from '../env.js'
import { SHARE_PRIVACY_HEADERS } from '../shares/share-http.js'
import { SharesService } from '../shares/shares.service.js'
import { ComparePreviewService } from './compare-preview.js'
import { injectMeta, renderHeroPreload, renderMetaTags } from './meta.js'
import {
  catalogMakeCardSlug,
  catalogMakeOfPath,
  catalogPageSlug,
  catalogSlugsOfPath,
  isCatalogIndexPath,
  PAGE_IMAGES,
  pageCardSlug,
  shareAliasCardSlug
} from './og/page-card.js'
import { PreviewService } from './preview.service.js'
import { NOINDEX, sitemapPaths } from './seo/sitemap.js'
import {
  DEFAULT_LANG,
  SHARE_ALIAS_PAGES,
  SHARE_EXPIRED_PAGE,
  sharedPhotoText,
  STATIC_PAGES,
  type PageText,
  resolveLang,
  isShareSection,
  sectionPageText,
  type Lang
} from './spa-text.js'

type CatalogPage = { meta: string; block: string }

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8'
}

const mimeOf = (path: string): string => {
  const dot = path.lastIndexOf('.')
  return (dot >= 0 && MIME[path.slice(dot)]) || 'application/octet-stream'
}

/** A malformed %-escape is a miss (falls through to the SPA), not a 500. */
const safeDecode = (s: string): string => {
  try {
    return decodeURIComponent(s)
  } catch {
    return ''
  }
}

/** Catalog pages change with the monthly ingest, so the edge may keep them a day and serve stale for a week while it refreshes. */
const CATALOG_PAGE_CACHE = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800'

// Must revalidate every load, or a stale service worker / manifest pins users to an old build.
const NO_CACHE_FILES = new Set(['sw.js', 'registerSW.js', 'manifest.webmanifest'])

const cacheControlOf = (rel: string): string => {
  if (rel.startsWith('assets/')) return 'public, max-age=31536000, immutable'
  if (NO_CACHE_FILES.has(rel)) return 'no-cache'
  return 'public, max-age=86400'
}

/**
 * Serves the built web app and injects per-plate / per-VIN meta tags into
 * index.html on deep links. Inactive unless WEB_DIST_DIR is set — in dev the
 * Vite server on :5173 owns the frontend.
 */
@ApiExcludeController()
@Controller()
export class SpaController {
  private readonly env = loadEnv()
  private readonly distDir = this.env.WEB_DIST_DIR ? resolve(this.env.WEB_DIST_DIR) : null
  private indexHtmlCache: string | null = null
  private indexStamp = ''
  // Bounded: one entry per known route × language, plus one shared '*' entry per language.
  private readonly staticMetaCache = new Map<string, string>()

  constructor(
    @Inject(PreviewService) private readonly previews: PreviewService,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(SharesService) private readonly shares: SharesService,
    @Inject(ComparePreviewService) private readonly compare: ComparePreviewService,
    @Inject(LossesService) private readonly losses: LossesService,
    @Inject(WikiService) private readonly wiki: WikiService
  ) {}

  @Get()
  root(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    return this.render('/', req, reply)
  }

  @Get('*')
  async serve(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    const pathname = (req.url.split('?')[0] ?? '/') || '/'
    // An unknown API path is a JSON 404 (Nest's default body), never the SPA shell with a 200.
    if (pathname === '/api' || pathname.startsWith('/api/')) throw new NotFoundException()
    const rel = safeDecode(pathname.replace(/^\/+/, ''))

    // real file under the dist dir → serve it
    if (this.distDir && rel && !rel.includes('..')) {
      const filePath = normalize(join(this.distDir, rel))
      if (filePath.startsWith(this.distDir + sep)) {
        try {
          if ((await stat(filePath)).isFile()) {
            reply.type(mimeOf(filePath)).header('cache-control', cacheControlOf(rel)).send(createReadStream(filePath))
            return
          }
        } catch {
          /* fall through to SPA */
        }
      }
    }

    await this.render(pathname, req, reply)
  }

  private async render(pathname: string, req: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!this.distDir) {
      throw new NotFoundException(
        'Web app is not built. Run the Vite dev server (pnpm --filter @carplates/web dev) or set WEB_DIST_DIR.'
      )
    }
    const html = await this.loadIndex()
    const query = req.query as { lang?: string; section?: string; p?: string; a?: string; b?: string } | undefined
    const lang = resolveLang(query?.lang)
    const section = query?.section
    const shared = await this.sharedPhotoMeta(pathname, query?.p, lang)
    if (shared) {
      // A capability link: never cached, never indexed, no Referer (the token is in the URL).
      reply
        .type('text/html; charset=utf-8')
        .header('cache-control', 'no-store')
        .header('x-robots-tag', SHARE_PRIVACY_HEADERS['x-robots-tag'])
        .header('referrer-policy', SHARE_PRIVACY_HEADERS['referrer-policy'])
        .send(injectMeta(html, shared))
      return
    }
    const catalog = await this.catalogPageOf(pathname, lang)
    const meta = catalog?.meta ?? (await this.metaFor(pathname, lang, section, { a: query?.a, b: query?.b }))
    reply
      .type('text/html; charset=utf-8')
      .header('cache-control', catalog ? CATALOG_PAGE_CACHE : 'no-cache')
      .send(catalog ? injectRoot(injectMeta(html, meta), catalog.block) : injectMeta(html, meta))
  }

  /**
   * Meta tags of `/<plate>?p=<token>` (a shared photo): the photo itself as `og:image`, or a neutral "link expired" block when
   * the share is expired, deleted or the token is not valid. `null` for any other path (those take the normal route).
   */
  private async sharedPhotoMeta(pathname: string, token: string | undefined, lang: Lang): Promise<string | null> {
    const segments = pathname.split('/').filter(Boolean)
    if (!token || segments.length !== 1 || `/${segments[0]}` in STATIC_PAGES) return null
    const siteUrl = this.env.PUBLIC_SITE_URL
    const share = shareTokenSchema.safeParse(token).success ? await this.shares.metaFor(token) : null
    if (!share) {
      return renderMetaTags({
        siteUrl,
        path: '',
        lang,
        ...SHARE_EXPIRED_PAGE[lang],
        image: `${siteUrl}/og/default.png${lang === DEFAULT_LANG ? '' : `?lang=${lang}`}`,
        noindex: true
      })
    }
    const preview = await this.previews.describe(share.plate, lang)
    return renderMetaTags({
      siteUrl,
      path: `/${encodeURIComponent(share.plate)}?p=${token}`,
      lang,
      ...sharedPhotoText(lang, share.plate, share.expiresAt, preview),
      image: `${siteUrl}/api/shares/${token}/og`,
      imageType: 'image/jpeg',
      ...(share.width && share.height && { imageSize: { width: share.width, height: share.height } }),
      noindex: true
    })
  }

  /** Re-read when the file changes: a web deploy repoints `WEB_DIST_DIR` (a symlink) without restarting the API. */
  private async loadIndex(): Promise<string> {
    const file = join(this.distDir as string, 'index.html')
    const { mtimeMs, size } = await stat(file)
    const stamp = `${mtimeMs}:${size}`
    if (this.indexHtmlCache && this.indexStamp === stamp) return this.indexHtmlCache
    this.indexHtmlCache = await readFile(file, 'utf8')
    this.indexStamp = stamp
    return this.indexHtmlCache
  }

  /**
   * Meta tags + the `#root` block of a catalog page (`/cars`, `/cars/:make`, `/cars/:make/:model`), or null for any other
   * path or a make/model with no page (those fall through to the normal unknown-path handling).
   */
  private async catalogPageOf(pathname: string, lang: Lang): Promise<CatalogPage | null> {
    if (isCatalogIndexPath(pathname)) return this.catalogIndexPage(lang)
    const slugs = catalogSlugsOfPath(pathname)
    if (slugs) {
      const model = await this.catalog.get(slugs.make, slugs.model)
      return model
        ? this.page(this.catalogMeta(model, lang), catalogSeoBlock(model, lang), { kind: 'model', data: model })
        : null
    }
    const makeSlug = catalogMakeOfPath(pathname)
    const make = makeSlug ? await this.catalog.make(makeSlug) : null
    return make
      ? this.page(this.catalogMakeMeta(make, lang), catalogMakeSeoBlock(make, lang), { kind: 'make', data: make })
      : null
  }

  /** `/cars` is a static page (title, sitemap entry), plus the make list in the block. */
  private async catalogIndexPage(lang: Lang): Promise<CatalogPage> {
    const siteUrl = this.env.PUBLIC_SITE_URL
    const langQuery = lang === DEFAULT_LANG ? '' : `?lang=${lang}`
    const makes = await this.catalog.makes()
    return this.page(
      renderMetaTags({
        siteUrl,
        path: CATALOG_INDEX_PATH,
        lang,
        ...(STATIC_PAGES[CATALOG_INDEX_PATH] as NonNullable<(typeof STATIC_PAGES)[string]>)[lang],
        image: `${siteUrl}/og/page/${pageCardSlug(CATALOG_INDEX_PATH)}.png${langQuery}`,
        alternates: true,
        jsonLd: breadcrumbJsonLd(siteUrl, catalogCrumbs(lang), lang)
      }),
      catalogIndexSeoBlock(makes, lang),
      { kind: 'makes', data: { makes } }
    )
  }

  /** The page's own data rides in the head (`#root` is cleared by React), so the client renders it without a fetch. */
  private page(meta: string, block: string, embed: CatalogEmbed): CatalogPage {
    return { meta: `${meta}\n    ${renderCatalogData(embed)}`, block }
  }

  private catalogMakeMeta(make: CatalogMake, lang: Lang): string {
    const siteUrl = this.env.PUBLIC_SITE_URL
    const langQuery = lang === DEFAULT_LANG ? '' : `?lang=${lang}`
    return renderMetaTags({
      siteUrl,
      path: catalogMakePath(make.make),
      lang,
      ...catalogMakePageText(make, lang),
      image: `${siteUrl}/og/page/${catalogMakeCardSlug(make.make)}.png${langQuery}`,
      noindex: !make.indexable,
      alternates: make.indexable,
      jsonLd: breadcrumbJsonLd(siteUrl, catalogCrumbs(lang, { slug: make.make, name: make.makeName }), lang)
    })
  }

  /** Thin pages (below the threshold or outside the MVP set) stay reachable but `noindex`. */
  private catalogMeta(model: CatalogModel, lang: Lang): string {
    const siteUrl = this.env.PUBLIC_SITE_URL
    const langQuery = lang === DEFAULT_LANG ? '' : `?lang=${lang}`
    return renderMetaTags({
      siteUrl,
      path: catalogPath(model.make, model.model),
      lang,
      ...catalogPageText(model, lang),
      image: `${siteUrl}/og/page/${catalogPageSlug(model.make, model.model)}.png${langQuery}`,
      noindex: !model.indexable,
      alternates: model.indexable,
      jsonLd: [breadcrumbJsonLd(siteUrl, catalogModelCrumbs(model, lang), lang), catalogCarJsonLd(siteUrl, model, lang)]
    })
  }

  /**
   * `/alarms?section=losses|map` share links: the losses card (day count, headline counters) or the live alert-map card, each with
   * its own `og:url` so Telegram / Facebook cache them apart from the page itself. Never indexed.
   */
  private async alarmsSectionMeta(
    section: 'losses' | 'map',
    lang: Lang,
    langQuery: string,
    aliasPath?: string
  ): Promise<string> {
    const siteUrl = this.env.PUBLIC_SITE_URL
    const base = STATIC_PAGES['/alarms']?.[lang] as PageText
    let text: PageText = base
    if (section === 'losses') {
      const data = await this.losses.latest().catch(() => null)
      if (data) text = lossesPreviewText(lang, data)
    }
    const tail = `?section=${section}${lang === DEFAULT_LANG ? '' : `&lang=${lang}`}`
    return renderMetaTags({
      siteUrl,
      path: '/alarms',
      ogUrl: aliasPath ? `${siteUrl}${aliasPath}${langQuery}` : `${siteUrl}/alarms${tail}`,
      lang,
      title: text.title,
      description: text.description,
      image: `${siteUrl}/og/${section === 'losses' ? 'losses' : 'alarms'}.png${langQuery}`,
      noindex: true
    })
  }

  /** Preload tag of the stored hero photo (storage only, never a live Commons call); '' when none is stored yet. */
  private async heroPreload(preview: { vehicle?: { brand: string; model: string; year: number } }): Promise<string> {
    const v = preview.vehicle
    if (!v) return ''
    const stored = await this.wiki.peekImage(v.brand, v.model, v.year).catch(() => null)
    return stored?.image?.url ? renderHeroPreload(commonsThumbUrl(stored.image.url, HERO_THUMB_WIDTH)) : ''
  }

  /**
   * Plate/VIN deep links get per-vehicle tags (first load only — in-app navigation never hits the
   * server); every other path gets its static page tags, rendered once per path+language and cached.
   */
  private async metaFor(
    pathname: string,
    lang: Lang,
    section?: string,
    pair?: { a?: string; b?: string },
    aliasPath?: string
  ): Promise<string> {
    const segments = pathname.split('/').filter(Boolean)
    const siteUrl = this.env.PUBLIC_SITE_URL
    const langQuery = lang === DEFAULT_LANG ? '' : `?lang=${lang}`

    // Section share link `/s/<plate|vin|alarms>/<section>`: the target's section preview, with the alias itself as og:url
    // (its own preview-cache key), then the SPA redirects to `/<target>?section=<section>`. Other static targets are unknown paths.
    const sectionAlias = aliasPath ? null : sectionAliasOfPath(pathname)
    if (sectionAlias && (sectionAlias.target === 'alarms' || !(`/${sectionAlias.target}` in STATIC_PAGES))) {
      const { target, section: id } = sectionAlias
      return this.metaFor(`/${encodeURIComponent(target)}`, lang, id, pair, sectionAliasPath(target, id))
    }

    // Share/campaign link: its own preview here (scrapers do not run JS), then the SPA sends the visitor to the home page.
    // og:url stays the alias itself - pointing it at `/` would make Facebook re-scrape the home page's tags instead.
    const alias = shareAliasOfPath(pathname)
    if (alias) {
      const cacheKey = `go:${alias}:${lang}`
      let block = this.staticMetaCache.get(cacheKey)
      if (!block) {
        block = renderMetaTags({
          siteUrl,
          path: shareAliasPath(alias),
          lang,
          ...SHARE_ALIAS_PAGES[alias][lang],
          image: `${siteUrl}/og/page/${shareAliasCardSlug(alias)}.png${langQuery}`,
          noindex: true
        })
        this.staticMetaCache.set(cacheKey, block)
      }
      return block
    }

    if (segments.length === 1 && !(`/${segments[0]}` in STATIC_PAGES)) {
      const query = decodeURIComponent(segments[0] as string)
      const preview = await this.previews.describe(query, lang)
      if (preview) {
        const base = section === 'value' ? await this.previews.describeValue(preview, lang) : preview
        const text = section === 'value' ? base : sectionPageText(lang, base, section)
        const platePath = `/${encodeURIComponent(preview.value)}`
        const hero = await this.heroPreload(preview)
        const tags = renderMetaTags({
          siteUrl,
          path: platePath,
          ogUrl: aliasPath
            ? `${siteUrl}${aliasPath}${langQuery}`
            : isShareSection(section)
              ? `${siteUrl}${platePath}?section=${encodeURIComponent(section)}${lang === DEFAULT_LANG ? '' : `&lang=${lang}`}`
              : undefined,
          lang,
          title: text.title,
          description: text.description,
          image: `${siteUrl}/og/${encodeURIComponent(preview.value)}.png${langQuery}`,
          noindex: true
        })
        return hero
          ? `${tags}
    ${hero}`
          : tags
      }
    }

    // `/compare?a=…&b=…`: both cars in the title, the description and the card (a half-filled link keeps the static tags).
    if (
      segments.length === 1 &&
      segments[0] === 'compare' &&
      typeof pair?.a === 'string' &&
      typeof pair.b === 'string'
    ) {
      const text = await this.compare.describe(pair.a, pair.b, lang)
      if (text) {
        const pairQuery = new URLSearchParams({ a: pair.a, b: pair.b })
        if (lang !== DEFAULT_LANG) pairQuery.set('lang', lang)
        return renderMetaTags({
          siteUrl,
          path: '/compare',
          ogUrl: `${siteUrl}/compare?${pairQuery.toString()}`,
          lang,
          title: text.title,
          description: text.description,
          image: `${siteUrl}/og/compare.png?${pairQuery.toString()}`,
          noindex: true
        })
      }
    }

    const path = `/${segments.join('/')}`
    if (path === '/alarms' && (section === 'losses' || section === 'map')) {
      return await this.alarmsSectionMeta(section, lang, langQuery, aliasPath)
    }
    const known = path in STATIC_PAGES
    const cacheKey = `${known ? path : '*'}:${lang}`
    let block = this.staticMetaCache.get(cacheKey)
    if (!block) {
      const page = (STATIC_PAGES[known ? path : '/'] as NonNullable<(typeof STATIC_PAGES)[string]>)[lang]
      block = renderMetaTags({
        siteUrl,
        path: known && path !== '/' ? path : '',
        lang,
        ...page,
        image: PAGE_IMAGES[path]
          ? `${siteUrl}${PAGE_IMAGES[path]}`
          : `${siteUrl}/og/${path === '/alarms' ? 'alarms' : known && pageCardSlug(path) ? `page/${pageCardSlug(path)}` : 'default'}.png${langQuery}`,
        // Unknown paths (typos, not-found plates) shouldn't be indexed under the home page's tags.
        noindex: !known || NOINDEX.has(path),
        alternates: known && sitemapPaths().includes(path)
      })
      this.staticMetaCache.set(cacheKey, block)
    }
    return block
  }
}

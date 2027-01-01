import { Controller, Get, Header, Inject, Query } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { RELEASES } from '@carplates/shared/releases'

import { CatalogService } from '@/catalog/catalog.service.js'
import { loadEnv } from '@/env.js'
import { FEED_PATH } from '@/feed/feed-link.js'
import { renderFeed } from '@/feed/feed.js'
import { resolveLang, type Lang } from '@/spa/spa-text.js'
import { INDEXNOW_KEY } from './indexnow.js'
import { renderCatalogSitemap, renderRobots, renderSitemap, renderSitemapIndex } from './sitemap.js'

/** Generated from PUBLIC_SITE_URL so the absolute URLs match the environment (the static robots.txt can't know it). */
@ApiExcludeController()
@Controller()
export class SeoController {
  private readonly siteUrl = loadEnv().PUBLIC_SITE_URL.replace(/\/+$/, '')

  /** The content only changes with a deploy, so each language is rendered once. */
  private readonly feeds = new Map<Lang, string>()

  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get('sitemap.xml')
  @Header('content-type', 'application/xml; charset=utf-8')
  @Header('cache-control', 'public, max-age=86400')
  sitemap(): string {
    return renderSitemapIndex(this.siteUrl)
  }

  @Get('sitemap-pages.xml')
  @Header('content-type', 'application/xml; charset=utf-8')
  @Header('cache-control', 'public, max-age=86400')
  sitemapPages(): string {
    return renderSitemap(this.siteUrl)
  }

  @Get('sitemap-cars.xml')
  @Header('content-type', 'application/xml; charset=utf-8')
  @Header('cache-control', 'public, max-age=86400')
  async sitemapCars(): Promise<string> {
    return renderCatalogSitemap(this.siteUrl, await this.catalog.indexable(), await this.catalog.indexableMakes())
  }

  /** Atom feed of site updates and guides, one per language. Outside `/api/`, which robots.txt blocks. */
  @Get(FEED_PATH.slice(1))
  @Header('content-type', 'application/atom+xml; charset=utf-8')
  @Header('cache-control', 'public, max-age=3600')
  feed(@Query('lang') rawLang?: unknown): string {
    // Anything but a known language (or a repeated parameter) is the default feed.
    const lang = resolveLang(rawLang)
    const cached = this.feeds.get(lang) ?? renderFeed(this.siteUrl, lang, RELEASES)
    this.feeds.set(lang, cached)
    return cached
  }

  @Get('robots.txt')
  @Header('content-type', 'text/plain; charset=utf-8')
  @Header('cache-control', 'public, max-age=86400')
  robots(): string {
    return renderRobots(this.siteUrl)
  }

  /** IndexNow key file: the body is the key itself, which proves we own the host. */
  @Get(`${INDEXNOW_KEY}.txt`)
  @Header('content-type', 'text/plain; charset=utf-8')
  @Header('cache-control', 'public, max-age=86400')
  indexNowKey(): string {
    return INDEXNOW_KEY
  }
}

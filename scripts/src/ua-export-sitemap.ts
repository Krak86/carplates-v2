/**
 * Pure parsers for the ua-export.com sitemaps (ua-export-fetch.ts): the index lists one product sitemap per month
 * (`sitemap-pt-product-YYYY-MM.xml`), and each of those lists product pages under `/shop/`.
 */
import { load } from 'cheerio'

export const UA_EXPORT_ORIGIN = 'https://www.ua-export.com'

const HOSTS = new Set(['ua-export.com', 'www.ua-export.com'])
const PRODUCT_SITEMAP_PATH = /^\/sitemap-pt-product-\d{4}-\d{2}\.xml$/
const PRODUCT_PATH = /^\/shop\/.+/

/** The `<loc>` paths on the site itself that match `pattern`, as absolute URLs on the canonical origin, deduped. */
function sitePaths(xml: string, pattern: RegExp): string[] {
  const $ = load(xml, { xml: true })
  const urls = new Set<string>()
  $('loc').each((_, el) => {
    const url = URL.parse($(el).text().trim())
    if (url && HOSTS.has(url.hostname) && pattern.test(url.pathname)) urls.add(`${UA_EXPORT_ORIGIN}${url.pathname}`)
  })
  return [...urls].sort()
}

export const parseProductSitemaps = (indexXml: string): string[] => sitePaths(indexXml, PRODUCT_SITEMAP_PATH)

export const parseProductUrls = (sitemapXml: string): string[] => sitePaths(sitemapXml, PRODUCT_PATH)

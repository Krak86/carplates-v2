import { describe, expect, it } from 'vitest'

import { parseProductSitemaps, parseProductUrls } from './ua-export-sitemap.js'

const INDEX = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://www.ua-export.com/sitemap-misc.xml</loc></sitemap>
  <sitemap><loc>https://www.ua-export.com/sitemap-tax-product_cat.xml</loc></sitemap>
  <sitemap><loc>https://www.ua-export.com/sitemap-pt-product-2018-04.xml</loc></sitemap>
  <sitemap><loc>https://ua-export.com/sitemap-pt-product-2017-12.xml</loc></sitemap>
  <sitemap><loc>https://www.ua-export.com/sitemap-pt-post-2018-03.xml</loc></sitemap>
</sitemapindex>`

const PRODUCTS = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.ua-export.com/shop/avtobusy/etalon/baz-a079-14/</loc></url>
  <url><loc>http://ua-export.com/shop/avtobusy/etalon/baz-a079-14/</loc></url>
  <url><loc>
    https://www.ua-export.com/shop/avtobusy/etalon/a081/?utm=1
  </loc></url>
  <url><loc>https://www.ua-export.com/shop/</loc></url>
  <url><loc>https://www.ua-export.com/about/</loc></url>
  <url><loc>https://example.com/shop/avtobusy/x/</loc></url>
  <url><loc>not a url</loc></url>
</urlset>`

describe('ua-export sitemaps', () => {
  it('keeps only the product sitemaps of the index, on the canonical origin', () => {
    expect(parseProductSitemaps(INDEX)).toEqual([
      'https://www.ua-export.com/sitemap-pt-product-2017-12.xml',
      'https://www.ua-export.com/sitemap-pt-product-2018-04.xml'
    ])
  })

  it('lists /shop/ product pages once each, without query strings or foreign hosts', () => {
    expect(parseProductUrls(PRODUCTS)).toEqual([
      'https://www.ua-export.com/shop/avtobusy/etalon/a081/',
      'https://www.ua-export.com/shop/avtobusy/etalon/baz-a079-14/'
    ])
  })

  it('returns nothing for an empty or non-XML body', () => {
    expect(parseProductUrls('')).toEqual([])
    expect(parseProductSitemaps('<html><body>blocked</body></html>')).toEqual([])
  })
})

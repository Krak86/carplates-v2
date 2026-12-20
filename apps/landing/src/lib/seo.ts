import { HREFLANG, type Locale } from './locales.ts'

/** JSON-LD helpers (schema.org). Each returns a plain object; `jsonLdScript` serialises it safely for an inline script. */

export type JsonLd = Record<string, unknown>

/** `<` is escaped so a CMS string can never close the script element. */
export function jsonLdScript(data: JsonLd): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function websiteLd(args: { site: string; name: string; description: string; locale: Locale }): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: args.name,
    url: args.site,
    description: args.description,
    inLanguage: HREFLANG[args.locale],
    publisher: { '@type': 'Organization', name: args.name, url: args.site }
  }
}

export function articleLd(args: {
  url: string
  headline: string
  description?: string | undefined
  image?: string | undefined
  published: string
  modified: string
  locale: Locale
  publisher: string
  site: string
}): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: args.headline,
    ...(args.description ? { description: args.description } : {}),
    ...(args.image ? { image: [args.image] } : {}),
    datePublished: args.published,
    dateModified: args.modified,
    inLanguage: HREFLANG[args.locale],
    mainEntityOfPage: args.url,
    author: { '@type': 'Organization', name: args.publisher, url: args.site },
    publisher: { '@type': 'Organization', name: args.publisher, url: args.site }
  }
}

export function faqLd(items: readonly { question: string; answer: string }[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer }
    }))
  }
}

export function breadcrumbLd(trail: readonly { name: string; url: string }[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url
    }))
  }
}

export function datasetLd(args: {
  name: string
  description: string
  url: string
  locale: Locale
  site: string
  publisher: string
}): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: args.name,
    description: args.description,
    url: args.url,
    inLanguage: HREFLANG[args.locale],
    isAccessibleForFree: true,
    creator: { '@type': 'Organization', name: args.publisher, url: args.site }
  }
}

/** A meta description: collapse whitespace, cut at a word boundary near 160 characters. */
export function metaDescription(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[,.;:\s]+$/, '')}…`
}

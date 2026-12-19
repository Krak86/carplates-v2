/** Site languages. Strapi locale codes are the same (`uk`, `ru`, `en`), unlike apps/web's pack name `ua`. */
export const LOCALES = ['uk', 'ru', 'en'] as const
export type Locale = (typeof LOCALES)[number]

/** Explicit, never `LOCALES[0]`. Served at `/`; the other languages are prefixed (`/ru/`, `/en/`). */
export const DEFAULT_LOCALE: Locale = 'uk'

/** `hreflang` / sitemap codes per locale. */
export const HREFLANG: Readonly<Record<Locale, string>> = { uk: 'uk-UA', ru: 'ru-UA', en: 'en' }

/** Open Graph `og:locale` per locale. */
export const OG_LOCALE: Readonly<Record<Locale, string>> = { uk: 'uk_UA', ru: 'ru_UA', en: 'en_US' }

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** Astro's `[...lang]` rest param: `undefined` = the default locale at the root, otherwise the prefix. */
export function localeFromParam(lang: string | undefined): Locale {
  if (lang === undefined) return DEFAULT_LOCALE
  if (isLocale(lang) && lang !== DEFAULT_LOCALE) return lang
  throw new Error(`Unknown locale route "${lang}"`)
}

/** The `[...lang]` param of a locale (the default locale has none). */
export function paramFromLocale(locale: Locale): string | undefined {
  return locale === DEFAULT_LOCALE ? undefined : locale
}

/** Path of a page in a locale, always with a leading and a trailing slash: `/` + `stories/x` -> `/ru/stories/x/`. */
export function localePath(locale: Locale, path = ''): string {
  const clean = path.replace(/^\/+|\/+$/g, '')
  const prefix = locale === DEFAULT_LOCALE ? '' : `/${locale}`
  return clean ? `${prefix}/${clean}/` : `${prefix}/`
}

export type Alternate = { locale: Locale; hreflang: string; href: string }

/** Absolute `hreflang` alternates for the locales a page exists in, plus `x-default` (the default locale, when present). */
export function alternatesFor(site: string, pathByLocale: Partial<Record<Locale, string>>): Alternate[] {
  const base = site.replace(/\/+$/, '')
  const list: Alternate[] = []
  for (const locale of LOCALES) {
    const path = pathByLocale[locale]
    if (path !== undefined) list.push({ locale, hreflang: HREFLANG[locale], href: `${base}${path}` })
  }
  const def = pathByLocale[DEFAULT_LOCALE]
  if (def !== undefined) list.push({ locale: DEFAULT_LOCALE, hreflang: 'x-default', href: `${base}${def}` })
  return list
}

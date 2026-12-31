import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { Lang } from '@/i18n'

const HTML_LANG: Record<Lang, string> = { ua: 'uk', ru: 'ru', en: 'en' }

/** Static route → the `nav.*` i18n key naming it. Search/deep-link routes set their own title. */
export const ROUTE_TITLE_KEYS: Record<string, string> = {
  '/about': 'nav.about',
  '/install': 'install.heading',
  '/ai': 'nav.ai',
  '/mcp': 'nav.mcp',
  '/privacy': 'legal.privacy.heading',
  '/terms': 'legal.terms.heading',
  '/contact': 'contact.heading',
  '/history': 'nav.history',
  '/favorites': 'nav.favorites',
  '/statistics': 'nav.statsHub',
  '/stats': 'nav.stats',
  '/cars': 'catalog.browseTitle',
  '/compare': 'compare.title',
  '/customs': 'customs.title',
  '/showroom': 'showroom.title',
  '/wanted': 'wanted.stats.title',
  '/auctions': 'auctions.page.title',
  '/fuel': 'nav.fuel',
  '/safety': 'nav.safety',
  '/road-safety': 'nav.roadSafety',
  '/alarms': 'nav.alarms',
  '/news': 'nav.news',
  '/discuss': 'nav.discuss',
  '/advanced-search': 'nav.advancedSearch',
  '/play': 'nav.play',
  '/race': 'nav.race',
  '/relax': 'nav.relax',
  '/fun-cards': 'nav.funCards',
  '/releases': 'nav.releases',
  '/alternatives': 'nav.alternatives',
  '/read': 'nav.read',
  '/read/body-types': 'nav.readBodyTypes',
  '/read/sizes': 'nav.readSizes',
  '/read/fleet': 'nav.readFleet',
  '/read/plates': 'nav.readPlates',
  '/read/generations': 'nav.readGenerations',
  '/read/electric': 'nav.readElectric',
  '/read/imports': 'nav.readImports',
  '/read/safety': 'nav.readSafety',
  '/read/fuel': 'nav.readFuel',
  '/read/vin': 'nav.readVin',
  '/read/extremes': 'nav.readExtremes',
  '/read/recalls': 'nav.readRecalls',
  '/read/auctions': 'nav.readAuctions',
  '/read/driver-docs': 'nav.readDriverDocs',
  '/share': 'nav.share',
  '/sitemap': 'nav.sitemap',
  '/data-status': 'nav.dataStatus',
  '/features': 'nav.features',
  '/settings': 'nav.settings',
  '/profile': 'auth.profile',
  '/login': 'auth.signIn',
  '/logout': 'auth.signOut',
  '/unsubscribe': 'digest.unsubscribe.title',
  '/admin': 'nav.admin'
}

/** `/cars/` → `/cars` (the router ignores a trailing slash, so the static-route lookups must too); `/` stays `/`. */
export const stripTrailingSlash = (pathname: string): string => pathname.replace(/\/+$/, '') || '/'

/** The title key of a static route, trailing slash tolerated; undefined for a plate / VIN / unknown path. */
export const routeTitleKey = (pathname: string): string | undefined => ROUTE_TITLE_KEYS[stripTrailingSlash(pathname)]

/**
 * Sets `document.title` (`"Cars UA - <page>"`, or the app name + tagline when `page` is null)
 * and keeps `<html lang>` in step with the UI language. Re-runs on language change.
 * `undefined` leaves the title to whichever page owns it (the search route, under `/:query`).
 */
export function useDocumentTitle(page: string | null | undefined): void {
  const { t, i18n } = useTranslation()
  const appName = t('app.title')
  const tagline = t('app.tagline')

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[i18n.language as Lang] ?? 'uk'
  }, [i18n.language])

  useEffect(() => {
    if (page === undefined) return
    document.title = page ? `${appName} - ${page}` : `${appName} - ${tagline}`
  }, [page, appName, tagline])
}

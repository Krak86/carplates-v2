import { PROD_URLS } from '../env.ts'

/**
 * Links from the landing to the main app (apps/web). `appBase` is `env.APP_URL`: production `https://carsua.app`,
 * `http://localhost:5173` under `astro dev`.
 */
export function appUrl(appBase: string, path = '/'): string {
  const clean = path.replace(/^\/+/, '')
  return `${appBase.replace(/\/+$/, '')}/${clean}`
}

/** A CMS-authored link (hero CTA, section CTA): the production app origin is swapped for `appBase`, anything else is kept. */
export function localizeAppLink(appBase: string, url: string): string {
  if (url === PROD_URLS.app || url.startsWith(`${PROD_URLS.app}/`)) {
    return appUrl(appBase, url.slice(PROD_URLS.app.length))
  }
  return url
}

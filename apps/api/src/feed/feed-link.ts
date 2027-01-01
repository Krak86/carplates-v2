/** URL and title of the per-language feed, shared by the feed itself and the page `<head>` (`spa/meta.ts`). */
import { DEFAULT_LANG, SITE_NAME, type Lang } from '@/spa/spa-text.js'

export const FEED_PATH = '/feed.xml'

export const FEED_TITLE: Record<Lang, string> = {
  ua: `${SITE_NAME} - новини сайту`,
  ru: `${SITE_NAME} - новости сайта`,
  en: `${SITE_NAME} - site updates`
}

export const feedUrl = (siteUrl: string, lang: Lang): string =>
  `${siteUrl}${FEED_PATH}${lang === DEFAULT_LANG ? '' : `?lang=${lang}`}`

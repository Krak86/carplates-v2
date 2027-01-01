/** What goes into `/feed.xml`: one entry per release day with `new` items, plus one per `/read` guide. */
import { GUIDE_FEED } from '@carplates/shared/guides'
import type { ReleaseDay } from '@carplates/shared/releases'

import { HREFLANG, langUrl } from '@/spa/meta.js'
import { SITE_NAME, STATIC_PAGES, type Lang } from '@/spa/spa-text.js'
import { renderAtom, type AtomEntry } from './atom.js'
import { feedUrl, FEED_TITLE } from './feed-link.js'

/** Newest entries kept: a reader only needs what it has not seen yet. */
export const FEED_MAX_ENTRIES = 50

const RELEASE_TITLE: Record<Lang, string> = { ua: 'Нове на сайті', ru: 'Новое на сайте', en: 'New on the site' }
const GUIDE_TITLE: Record<Lang, string> = { ua: 'Довідник', ru: 'Справочник', en: 'Guide' }
const DATE_LOCALE: Record<Lang, string> = { ua: 'uk-UA', ru: 'ru-RU', en: 'en-GB' }

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const atMidnight = (date: string): string => `${date}T00:00:00Z`

function releaseEntries(siteUrl: string, lang: Lang, days: readonly ReleaseDay[]): AtomEntry[] {
  const format = new Intl.DateTimeFormat(DATE_LOCALE[lang], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
  return days.flatMap(day => {
    const items = day.items.filter(i => i.group === 'new')
    if (items.length === 0) return []
    // The day's anchor on /releases, which the page scrolls to.
    const link = `${langUrl(siteUrl, '/releases', lang)}#${day.date}`
    return [
      {
        id: link,
        title: `${RELEASE_TITLE[lang]}: ${format.format(new Date(day.date))}`,
        link,
        updated: atMidnight(day.date),
        content: `<ul>${items.map(i => `<li>${escapeHtml(i[lang])}</li>`).join('')}</ul>`
      }
    ]
  })
}

function guideEntries(siteUrl: string, lang: Lang): AtomEntry[] {
  return Object.entries(GUIDE_FEED).map(([path, guide]) => {
    const link = langUrl(siteUrl, path, lang)
    // The page's server-side title without its " | Cars UA" tail.
    const title = STATIC_PAGES[path]![lang].title.replace(/\s*\|\s*Cars UA$/, '')
    return {
      id: link,
      title: `${GUIDE_TITLE[lang]}: ${title}`,
      link,
      updated: atMidnight(guide.published),
      content: `<p>${escapeHtml(guide.lead[lang])}</p>`
    }
  })
}

export function renderFeed(siteUrl: string, lang: Lang, days: readonly ReleaseDay[]): string {
  const entries = [...releaseEntries(siteUrl, lang, days), ...guideEntries(siteUrl, lang)]
    .sort((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, FEED_MAX_ENTRIES)
  const self = feedUrl(siteUrl, lang)
  return renderAtom({
    id: self,
    title: FEED_TITLE[lang],
    lang: HREFLANG[lang],
    self,
    home: langUrl(siteUrl, '/releases', lang),
    author: SITE_NAME,
    updated: entries[0]?.updated ?? atMidnight('1970-01-01'),
    entries
  })
}

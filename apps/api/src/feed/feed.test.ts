import { describe, expect, it } from 'vitest'
import { GUIDE_FEED } from '@carplates/shared/guides'
import { RELEASES, type ReleaseDay } from '@carplates/shared/releases'
import { item } from '@carplates/shared/releases/core'

import { LANGS, STATIC_PAGES } from '@/spa/spa-text.js'
import { escapeXml } from './atom.js'
import { FEED_MAX_ENTRIES, renderFeed } from './feed.js'

const SITE = 'https://carsua.app'

const DAYS: ReleaseDay[] = [
  {
    date: '2027-02-02',
    items: [
      item('new', 'Нове <b> & "це"', 'Новое', 'New <b> & "this"'),
      item('fix', 'Виправлення', 'Исправление', 'A fix')
    ]
  },
  { date: '2027-02-01', items: [item('improved', 'Краще', 'Лучше', 'Better')] }
]

const entries = (xml: string): string[] => xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []

describe('escapeXml', () => {
  it('escapes markup and drops characters XML does not allow', () => {
    expect(escapeXml(`<a href="x">'&'</a>\u0000\u000B\uFFFF`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;'
    )
    expect(escapeXml('🚗\n')).toBe('🚗\n')
  })
})

describe('renderFeed', () => {
  it('has one entry per release day with `new` items, linked to the day on /releases', () => {
    const xml = renderFeed(SITE, 'en', DAYS)
    const release = entries(xml).filter(e => e.includes('/releases'))
    expect(release).toHaveLength(1)
    expect(release[0]).toContain(`<id>${SITE}/releases?lang=en#2027-02-02</id>`)
    expect(release[0]).toContain('<updated>2027-02-02T00:00:00Z</updated>')
    expect(release[0]).toContain('New on the site: 2 February 2027')
    expect(release[0]).not.toContain('A fix')
  })

  it('escapes item text twice: once as HTML, once as XML', () => {
    expect(renderFeed(SITE, 'en', DAYS)).toContain('New &amp;lt;b&amp;gt; &amp;amp; &quot;this&quot;')
  })

  it('lists every guide with its publish date, newest entry first', () => {
    const xml = renderFeed(SITE, 'ua', DAYS)
    const all = entries(xml)
    expect(all).toHaveLength(Object.keys(GUIDE_FEED).length + 1)
    expect(all[0]).toContain('/releases#2027-02-02')
    expect(xml).toContain(`<id>${SITE}/read/vin</id>`)
    expect(xml).toContain('<updated>2027-02-02T00:00:00Z</updated>\n  <author>')
    const dates = all.map(e => /<updated>(.*?)</.exec(e)![1]!)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('declares its own language and URL', () => {
    expect(renderFeed(SITE, 'ua', DAYS)).toContain(`xml:lang="uk"`)
    expect(renderFeed(SITE, 'ua', DAYS)).toContain(`rel="self" type="application/atom+xml" href="${SITE}/feed.xml"`)
    expect(renderFeed(SITE, 'ru', DAYS)).toContain(`href="${SITE}/feed.xml?lang=ru"`)
  })

  it('renders the real log in every language, capped and with unique ids', () => {
    for (const lang of LANGS) {
      const all = entries(renderFeed(SITE, lang, RELEASES))
      expect(all.length).toBeLessThanOrEqual(FEED_MAX_ENTRIES)
      const ids = all.map(e => /<id>(.*?)</.exec(e)![1])
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('has a page title for every guide', () => {
    for (const path of Object.keys(GUIDE_FEED)) expect(STATIC_PAGES[path], path).toBeDefined()
  })
})

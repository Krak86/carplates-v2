/** Minimal Atom 1.0 serializer (RFC 4287). Pure: the entries are built in `feed.ts`. */
export type AtomEntry = {
  /** Stable forever: feed readers use it to tell a new entry from an updated one. */
  id: string
  title: string
  link: string
  /** RFC 3339 date-time. */
  updated: string
  /** HTML fragment (escaped into the XML here). */
  content: string
}

export type AtomFeed = {
  id: string
  title: string
  lang: string
  /** URL of this feed (`rel="self"`). */
  self: string
  /** The HTML page the feed belongs to. */
  home: string
  author: string
  updated: string
  entries: readonly AtomEntry[]
}

// Characters XML 1.0 does not allow at all (control codes, lone surrogates): one would make the whole feed unreadable.
const INVALID_XML = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu

export const escapeXml = (s: string): string =>
  s
    .replace(INVALID_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

const renderEntry = (e: AtomEntry): string => `  <entry>
    <id>${escapeXml(e.id)}</id>
    <title>${escapeXml(e.title)}</title>
    <link rel="alternate" type="text/html" href="${escapeXml(e.link)}"/>
    <published>${escapeXml(e.updated)}</published>
    <updated>${escapeXml(e.updated)}</updated>
    <content type="html">${escapeXml(e.content)}</content>
  </entry>`

export function renderAtom(feed: AtomFeed): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${escapeXml(feed.lang)}">
  <id>${escapeXml(feed.id)}</id>
  <title>${escapeXml(feed.title)}</title>
  <link rel="self" type="application/atom+xml" href="${escapeXml(feed.self)}"/>
  <link rel="alternate" type="text/html" href="${escapeXml(feed.home)}"/>
  <updated>${escapeXml(feed.updated)}</updated>
  <author>
    <name>${escapeXml(feed.author)}</name>
  </author>
${feed.entries.map(renderEntry).join('\n')}
</feed>
`
}

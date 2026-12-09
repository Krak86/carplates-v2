import { fileURLToPath } from 'node:url'
import { REGIONS } from '@carplates/shared'
import { describe, expect, it } from 'vitest'
import {
  AI_LANGS,
  chunkHash,
  docToChunks,
  loadHelpDocs,
  parseFrontMatter,
  planIndex,
  plateRegionDocs,
  type CorpusChunk,
  type CorpusDoc,
  type ExistingRow
} from './ai-corpus.js'

const CORPUS_DIR = fileURLToPath(new URL('../seed-data/ai-corpus', import.meta.url))

describe('parseFrontMatter', () => {
  it('reads title and url, quoted or not, and returns the body', () => {
    const { data, body } = parseFrontMatter('---\ntitle: "About: us"\nurl: /about\n---\n\nHello.\n', 'f.md')
    expect(data).toEqual({ title: 'About: us', url: '/about' })
    expect(body).toBe('Hello.')
  })

  it('handles CRLF and a BOM', () => {
    const { data, body } = parseFrontMatter('﻿---\r\ntitle: T\r\nurl: /x\r\n---\r\nBody\r\n', 'f.md')
    expect(data.title).toBe('T')
    expect(body).toBe('Body')
  })

  it.each([
    ['no front-matter', 'Hello', /missing front-matter/],
    ['unclosed', '---\ntitle: T\nurl: /x\nBody', /not closed/],
    ['no title', '---\nurl: /x\n---\nB', /title/],
    ['external url', '---\ntitle: T\nurl: https://x.test\n---\nB', /url/],
    ['unknown key', '---\ntitle: T\nurl: /x\ntitel: oops\n---\nB', /Unrecognized|unrecognized/],
    ['bad line', '---\ntitle T\n---\nB', /bad front-matter line/]
  ])('rejects %s', (_name, raw, message) => {
    expect(() => parseFrontMatter(raw, 'f.md')).toThrow(message)
  })
})

describe('chunkHash', () => {
  it('depends on source, doc, language and content', () => {
    const base = chunkHash('help', 'help/a', 'ua', 'text')
    expect(chunkHash('help', 'help/a', 'ua', 'text')).toBe(base)
    expect(chunkHash('law', 'help/a', 'ua', 'text')).not.toBe(base)
    expect(chunkHash('help', 'help/b', 'ua', 'text')).not.toBe(base)
    expect(chunkHash('help', 'help/a', 'en', 'text')).not.toBe(base)
    expect(chunkHash('help', 'help/a', 'ua', 'text2')).not.toBe(base)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('docToChunks', () => {
  const doc: CorpusDoc = {
    source: 'help',
    docId: 'help/a',
    lang: 'en',
    title: 'Guide',
    url: '/g',
    body: 'Intro.\n\n## Part\n\nText.'
  }

  it('puts the title on top of every chunk and carries the metadata', () => {
    const out = docToChunks(doc)
    expect(out.map(c => c.content)).toEqual(['Guide\n\nIntro.', 'Guide / Part\n\nText.'])
    expect(out.every(c => c.url === '/g' && c.title === 'Guide' && c.lang === 'en')).toBe(true)
  })

  it('drops a chunk whose text repeats inside the document', () => {
    const twice = docToChunks({ ...doc, body: '## Part\n\nSame.\n\n## Part\n\nSame.' })
    expect(twice).toHaveLength(1)
  })
})

describe('plateRegionDocs', () => {
  const docs = plateRegionDocs()

  it('has one document per language with the same id', () => {
    expect(docs.map(d => d.lang)).toEqual([...AI_LANGS])
    expect(new Set(docs.map(d => d.docId))).toEqual(new Set(['help/plate-regions']))
  })

  it('mentions every plate prefix of REGIONS, with its Latin look-alike', () => {
    for (const d of docs) for (const prefix of Object.keys(REGIONS)) expect(d.body).toContain(prefix)
    expect(docs[2]!.body).toContain('КА (KA)')
  })

  it('localizes region names and the series text', () => {
    expect(docs[0]!.body).toContain('Дніпропетровська область')
    expect(docs[1]!.body).toContain('Днепропетровская область')
    expect(docs[2]!.body).toContain('Dnipropetrovsk Oblast')
    expect(docs[2]!.body).toContain('Diia')
  })

  it('chunks into several pieces, each under the embedder limit', () => {
    for (const d of docs) {
      const chunks = docToChunks(d)
      expect(chunks.length).toBeGreaterThan(2)
      expect(chunks.every(c => c.content.length <= 1200)).toBe(true)
    }
  })
})

describe('help corpus files', () => {
  it('loads, has the same files in every language and a valid url on each', async () => {
    const docs = await loadHelpDocs(CORPUS_DIR)
    expect(docs.length).toBeGreaterThanOrEqual(AI_LANGS.length * 4)
    const hashes = docs.flatMap(d => docToChunks(d)).map(c => c.contentHash)
    expect(new Set(hashes).size).toBe(hashes.length)
  })

  it('has no em dash in user-visible text', async () => {
    const docs = [...(await loadHelpDocs(CORPUS_DIR)), ...plateRegionDocs()]
    for (const d of docs) expect(`${d.title}\n${d.body}`, `${d.lang}/${d.docId}`).not.toContain('—')
  })
})

describe('planIndex', () => {
  const chunk = (n: number, title = 'T'): CorpusChunk => ({
    source: 'help',
    docId: 'help/a',
    lang: 'en',
    title,
    url: '/a',
    models: null,
    content: `c${n}`,
    contentHash: `h${n}`
  })
  const row = (n: number, model = 'm1', title = 'T'): ExistingRow => ({
    contentHash: `h${n}`,
    model,
    title,
    url: '/a',
    models: null
  })

  it('embeds only new hashes, keeps unchanged, deletes vanished ones', () => {
    const plan = planIndex([chunk(1), chunk(2)], [row(1), row(3)], 'm1')
    expect(plan.embed.map(c => c.contentHash)).toEqual(['h2'])
    expect(plan.unchanged).toBe(1)
    expect(plan.deleteHashes).toEqual(['h3'])
    expect(plan.retitle).toEqual([])
  })

  it('re-embeds a row made by another model', () => {
    expect(planIndex([chunk(1)], [row(1, 'old')], 'm1').embed).toHaveLength(1)
  })

  it('updates the title without embedding', () => {
    const plan = planIndex([chunk(1, 'New')], [row(1)], 'm1')
    expect(plan.embed).toEqual([])
    expect(plan.retitle).toHaveLength(1)
  })

  it('retitles a row whose model list changed, without embedding', () => {
    const wanted = { ...chunk(1), models: ['a/b'] }
    const plan = planIndex([wanted], [row(1)], 'm1')
    expect(plan.embed).toEqual([])
    expect(plan.retitle).toHaveLength(1)
    expect(planIndex([wanted], [{ ...row(1), models: ['a/b'] }], 'm1').unchanged).toBe(1)
  })

  it('does nothing for an identical corpus', () => {
    expect(planIndex([chunk(1)], [row(1)], 'm1')).toEqual({ embed: [], retitle: [], deleteHashes: [], unchanged: 1 })
  })
})

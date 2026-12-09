/**
 * The AI corpus: reads the markdown files under `seed-data/ai-corpus`, generates the plate-region text from `@carplates/shared`
 * (never a second copy of the region table), turns documents into hashed chunks and plans what `pnpm ai:index` must write.
 * Pure apart from the file reads in `loadHelpDocs`; the database and the model live in `ai-index.ts`.
 */
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AiChunkSource } from '@carplates/db'
import { LEGACY_REGIONS, PLATE_SERIES, REGIONS, denormalizePlate, localizeRegion } from '@carplates/shared'
import { z } from 'zod'
import { chunkMarkdown } from './ai-chunk.js'

export const AI_LANGS = ['ua', 'ru', 'en'] as const
export type AiLang = (typeof AI_LANGS)[number]

/** Front-matter of every corpus file. `url` is an in-app path the result card links to. */
export const frontMatterSchema = z
  .object({
    title: z.string().min(1).max(200),
    url: z.string().regex(/^\/\S*$/, 'url must be an in-app path starting with "/"')
  })
  .strict()
export type FrontMatter = z.infer<typeof frontMatterSchema>

export type CorpusDoc = {
  source: AiChunkSource
  /** Same across languages ("help/search"); `lang` tells the translations apart. */
  docId: string
  lang: AiLang
  title: string
  url: string
  /** Every `<make>/<model>` slug the document covers (recalls); omitted = none. */
  models?: string[]
  /** Markdown without the title heading (`docToChunks` adds it). */
  body: string
}

export type CorpusChunk = {
  source: AiChunkSource
  docId: string
  lang: AiLang
  title: string
  url: string
  models: string[] | null
  content: string
  contentHash: string
}

/** Splits `---` front-matter off a markdown file and validates it. `file` is only for the error message. */
export function parseFrontMatter(raw: string, file: string): { data: FrontMatter; body: string } {
  const text = raw.replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n')
  if (!text.startsWith('---\n')) throw new Error(`${file}: missing front-matter`)
  const end = text.indexOf('\n---', 4)
  if (end < 0) throw new Error(`${file}: front-matter is not closed`)
  const fields: Record<string, string> = {}
  for (const line of text.slice(4, end).split('\n')) {
    if (line.trim() === '') continue
    const colon = line.indexOf(':')
    if (colon < 1) throw new Error(`${file}: bad front-matter line "${line}"`)
    const value = line.slice(colon + 1).trim()
    const quoted = value.length >= 2 && /^["'].*["']$/u.test(value) && value.at(0) === value.at(-1)
    fields[line.slice(0, colon).trim()] = quoted ? value.slice(1, -1) : value
  }
  const parsed = frontMatterSchema.safeParse(fields)
  if (!parsed.success)
    throw new Error(`${file}: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  return { data: parsed.data, body: text.slice(text.indexOf('\n', end + 1) + 1).trim() }
}

/**
 * Reads `help/<lang>/*.md`. The cross-language weak spot of the embedder (docs/ai-chat-plan.md "Embedder") means each language
 * is written, not translated at query time: a file missing in one language is an error, not a silent gap.
 */
export async function loadHelpDocs(corpusDir: string): Promise<CorpusDoc[]> {
  const docs: CorpusDoc[] = []
  for (const lang of AI_LANGS) {
    const dir = join(corpusDir, 'help', lang)
    for (const name of (await readdir(dir)).filter(n => n.endsWith('.md')).sort()) {
      const file = join(dir, name)
      const { data, body } = parseFrontMatter(await readFile(file, 'utf8'), `help/${lang}/${name}`)
      docs.push({ source: 'help', docId: `help/${name.slice(0, -3)}`, lang, title: data.title, url: data.url, body })
    }
  }
  const stems = (lang: AiLang): string =>
    docs
      .filter(d => d.lang === lang)
      .map(d => d.docId)
      .join(',')
  for (const lang of AI_LANGS) {
    if (stems(lang) !== stems('ua'))
      throw new Error(`help corpus: ${lang} files differ from ua (${stems(lang)} vs ${stems('ua')})`)
  }
  return docs
}

const REGION_TEXT = {
  ua: {
    title: 'Коди регіонів на номерних знаках',
    intro:
      'Перші дві літери номерного знака показують регіон, де його видали. У кожного регіону по чотири пари літер (кирилицею; у дужках латинські відповідники). Це регіон видачі, а не де авто зараз: власник може залишити комбінацію й перенести її на інше авто, а з 2023 року може обирати її.',
    legacyHead: 'Старі номери (до 2004 року): двозначний код регіону',
    legacyIntro: 'Старі номери починаються з двох цифр коду регіону, наприклад 11АА1234.',
    seriesHead: 'Серії без регіону',
    seriesIntro: 'Не кожна комбінація літер вказує на область.',
    series: {
      diia: 'Серія DІ: номер замовлено через застосунок Дія.',
      driverCabinet: 'Серія ЕD: номер замовлено через Кабінет водія МВС.'
    },
    pairs: 'пари літер',
    code: 'код'
  },
  ru: {
    title: 'Коды регионов на номерных знаках',
    intro:
      'Первые две буквы номерного знака показывают регион, где его выдали. У каждого региона по четыре пары букв (кириллицей; в скобках латинские соответствия). Это регион выдачи, а не где машина сейчас: владелец может оставить комбинацию и перенести её на другое авто, а с 2023 года может выбирать её.',
    legacyHead: 'Старые номера (до 2004 года): двузначный код региона',
    legacyIntro: 'Старые номера начинаются с двух цифр кода региона, например 11АА1234.',
    seriesHead: 'Серии без региона',
    seriesIntro: 'Не каждая комбинация букв указывает на область.',
    series: {
      diia: 'Серия DІ: номер заказан через приложение Дія.',
      driverCabinet: 'Серия ЕD: номер заказан через Кабинет водителя МВД.'
    },
    pairs: 'пары букв',
    code: 'код'
  },
  en: {
    title: 'Region codes on Ukrainian licence plates',
    intro:
      'The first two letters of a plate show the region that issued it. Every region has four letter pairs (in Cyrillic; the Latin look-alikes are in brackets). This is the region of issue, not where the car is now: an owner can keep a combination and move it to another car, and since 2023 may choose it.',
    legacyHead: 'Old plates (before 2004): two-digit region code',
    legacyIntro: 'Old plates start with a two-digit region code, for example 11АА1234.',
    seriesHead: 'Series without a region',
    seriesIntro: 'Not every letter combination points to a region.',
    series: {
      diia: 'The DІ series: the plate was ordered through the Diia app.',
      driverCabinet: "The ЕD series: the plate was ordered through the MIA's Driver's Cabinet."
    },
    pairs: 'letter pairs',
    code: 'code'
  }
} as const satisfies Record<AiLang, unknown>

function groupByRegion(table: Readonly<Record<string, string>>): Map<string, string[]> {
  const byRegion = new Map<string, string[]>()
  for (const [prefix, region] of Object.entries(table)) byRegion.set(region, [...(byRegion.get(region) ?? []), prefix])
  return byRegion
}

/** The plate-prefix to region text, one paragraph per region, generated from `REGIONS` / `LEGACY_REGIONS` / `PLATE_SERIES`. */
export function plateRegionDocs(): CorpusDoc[] {
  return AI_LANGS.map(lang => {
    const t = REGION_TEXT[lang]
    const name = (region: string): string => localizeRegion(region, lang)
    const current = [...groupByRegion(REGIONS)].map(
      ([region, prefixes]) =>
        `${name(region)} - ${t.pairs}: ${prefixes.map(p => `${p} (${denormalizePlate(p)})`).join(', ')}`
    )
    const legacy = [...groupByRegion(LEGACY_REGIONS)].map(
      ([region, codes]) => `${name(region)} - ${t.code}: ${codes.join(', ')}`
    )
    const series = Object.values(PLATE_SERIES).map(s => t.series[s])
    const body = [
      t.intro,
      ...current,
      `## ${t.legacyHead}`,
      t.legacyIntro,
      ...legacy,
      `## ${t.seriesHead}`,
      t.seriesIntro,
      ...series
    ].join('\n\n')
    return { source: 'help', docId: 'help/plate-regions', lang, title: t.title, url: '/read/plates', body }
  })
}

/** sha256 of (source, doc_id, lang, content): the `content_hash` column; unchanged text is never re-embedded. */
export function chunkHash(source: string, docId: string, lang: string, content: string): string {
  return createHash('sha256').update([source, docId, lang, content].join('\0')).digest('hex')
}

/** A document as hashed chunks; the title becomes the top heading so every chunk carries its document context. */
export function docToChunks(doc: CorpusDoc): CorpusChunk[] {
  const seen = new Set<string>()
  const out: CorpusChunk[] = []
  for (const { content } of chunkMarkdown(`# ${doc.title}\n\n${doc.body}`)) {
    const contentHash = chunkHash(doc.source, doc.docId, doc.lang, content)
    if (seen.has(contentHash)) continue // identical text twice in one document: the hash column is UNIQUE
    seen.add(contentHash)
    out.push({
      source: doc.source,
      docId: doc.docId,
      lang: doc.lang,
      title: doc.title,
      url: doc.url,
      models: doc.models?.length ? doc.models : null,
      content,
      contentHash
    })
  }
  return out
}

export type ExistingRow = {
  contentHash: string
  model: string
  title: string
  url: string | null
  models: string[] | null
}

export type IndexPlan = {
  /** New text, or a row embedded by another model: needs an embedding. */
  embed: CorpusChunk[]
  /** Same text and model, but title / url / models changed: a cheap UPDATE, no embedding. */
  retitle: CorpusChunk[]
  /** Rows whose hash is no longer in the corpus. */
  deleteHashes: string[]
  unchanged: number
}

function sameList(a: string[] | null, b: string[] | null): boolean {
  if (!a || !b) return a === b
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/** `existing` must be limited to the sources this run manages, or other sources would be deleted. */
export function planIndex(wanted: CorpusChunk[], existing: ExistingRow[], model: string): IndexPlan {
  const have = new Map(existing.map(r => [r.contentHash, r]))
  const keep = new Set(wanted.map(c => c.contentHash))
  const plan: IndexPlan = { embed: [], retitle: [], deleteHashes: [], unchanged: 0 }
  for (const chunk of wanted) {
    const row = have.get(chunk.contentHash)
    if (!row || row.model !== model) plan.embed.push(chunk)
    else if (row.title !== chunk.title || row.url !== chunk.url || !sameList(row.models, chunk.models))
      plan.retitle.push(chunk)
    else plan.unchanged++
  }
  plan.deleteHashes = existing.filter(r => !keep.has(r.contentHash)).map(r => r.contentHash)
  return plan
}

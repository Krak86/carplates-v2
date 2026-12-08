/**
 * Database-backed sources of the AI corpus (A2c): the model catalog (`catalog`) and recall campaigns (`recall`). The text
 * building is pure (unit-tested); the loaders only read `registry.*` and return `CorpusDoc`s for `ai-index.ts`.
 *
 * Cross-language rule (docs/ai-chat-plan.md "Embedder"): a ua query does not reliably find an en passage, so every doc is one
 * row per language and a recall is indexed in a language only when its text exists in that language (the stored NLLB
 * translations, `registry.rdw_recall_texts`; Transport Canada's own English counts for `en`). Raw nl / en text is never
 * indexed under `ua` / `ru`. Recalls whose model has no catalog page are skipped (the card would have no link).
 */
import {
  caRecallModels,
  caRecalls,
  catalogAlias,
  brandPronunciation,
  catalogMake,
  catalogModel,
  rdwRecallModels,
  rdwRecalls,
  rdwRecallTexts,
  recallTextHash,
  type Db
} from '@carplates/db'
import { joinCaText, splitCaText } from '@carplates/shared'
import { sql, type SQL } from 'drizzle-orm'
import { AI_LANGS, type AiLang, type CorpusDoc } from './ai-corpus.js'

/** The language code of `registry.rdw_recall_texts` for each corpus language (the corpus says `ua`, the table `uk`). */
const TEXT_LANG: Record<AiLang, string> = { ua: 'uk', ru: 'ru', en: 'en' }

const MAX_ALIASES = 20
const MAX_MODELS_LISTED = 12

const CATALOG_TEXT = {
  ua: {
    model: (name: string) => `Модель ${name} в автокаталозі.`,
    aliases: 'Інші назви та написання',
    cyrillic: 'Кирилицею',
    make: (name: string) => `Марка ${name} в автокаталозі.`,
    models: 'Моделі'
  },
  ru: {
    model: (name: string) => `Модель ${name} в автокаталоге.`,
    aliases: 'Другие названия и написания',
    cyrillic: 'Кириллицей',
    make: (name: string) => `Марка ${name} в автокаталоге.`,
    models: 'Модели'
  },
  en: {
    model: (name: string) => `The ${name} model in the car catalog.`,
    aliases: 'Other names and spellings',
    cyrillic: '',
    make: (name: string) => `The ${name} make in the car catalog.`,
    models: 'Models'
  }
} as const satisfies Record<AiLang, unknown>

const RECALL_TEXT = {
  ua: {
    recall: 'Відкликання',
    rdw: 'Нідерланди (RDW)',
    ca: 'Канада (Transport Canada)',
    market: 'Ринок',
    models: 'Моделі'
  },
  ru: { recall: 'Отзыв', rdw: 'Нидерланды (RDW)', ca: 'Канада (Transport Canada)', market: 'Рынок', models: 'Модели' },
  en: {
    recall: 'Recall',
    rdw: 'Netherlands (RDW)',
    ca: 'Canada (Transport Canada)',
    market: 'Market',
    models: 'Models'
  }
} as const satisfies Record<AiLang, unknown>

const RDW_FIELDS = {
  ua: ['Дефект', 'Наслідки', 'Усунення'],
  ru: ['Дефект', 'Последствия', 'Устранение'],
  en: ['Defect', 'Consequences', 'Remedy']
} as const satisfies Record<AiLang, readonly string[]>

// ---------------------------------------------------------------- catalog

export type CatalogModelInput = {
  makeSlug: string
  modelSlug: string
  makeName: string
  modelName: string
  rank: number
}
export type CatalogAliasInput = { brand: string; model: string; makeSlug: string; modelSlug: string }
export type CatalogMakeInput = { makeSlug: string; makeName: string }
/** How a make is written in Cyrillic: `registry.brand_pronunciation.respell` of ua / ru (the en respelling is Latin phonetics, unused). */
export type CatalogCyrillicInput = { makeSlug: string; ua: string | null; ru: string | null }

const fold = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase()

/** A respelling without stress marks (U+0301): "Фо́льксваген" -> "Фольксваген". */
const unstress = (s: string): string => s.normalize('NFD').replaceAll('́', '').normalize('NFC').trim()

/**
 * Cyrillic spellings of a make for a corpus language: its own respelling first, then the other one when it differs (a ru
 * query often meets the ua docs and vice versa). English docs get none: they are searched with Latin text.
 */
export function cyrillicMakeNames(input: CatalogCyrillicInput | undefined, lang: AiLang): string[] {
  if (!input || lang === 'en') return []
  const ordered = lang === 'ua' ? [input.ua, input.ru] : [input.ru, input.ua]
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of ordered) {
    const name = raw ? unstress(raw) : ''
    if (!name || !/\p{Script=Cyrillic}/u.test(name) || seen.has(fold(name))) continue
    seen.add(fold(name))
    out.push(name)
  }
  return out
}

/** Distinct raw registry spellings of a model other than its canonical name, shortest first, capped. */
export function aliasSpellings(canonical: string, aliases: CatalogAliasInput[]): string[] {
  const seen = new Set([fold(canonical)])
  const out: string[] = []
  for (const a of aliases) {
    const text = `${a.brand} ${a.model}`.replace(/\s+/g, ' ').trim()
    if (!text || seen.has(fold(text))) continue
    seen.add(fold(text))
    out.push(text)
  }
  return out.toSorted((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, MAX_ALIASES)
}

const cyrillicLine = (label: string, names: string[]): string =>
  names.length > 0 ? `${label}: ${names.join(', ')}.` : ''

function modelDoc(
  m: CatalogModelInput,
  lang: AiLang,
  spellings: string[],
  cyrillic: CatalogCyrillicInput | undefined
): CorpusDoc {
  const t = CATALOG_TEXT[lang]
  const name = `${m.makeName} ${m.modelName}`
  const cyr = cyrillicMakeNames(cyrillic, lang).map(c => `${c} ${m.modelName}`)
  const body = [
    t.model(name),
    spellings.length > 0 ? `${t.aliases}: ${spellings.join(', ')}.` : '',
    cyrillicLine(t.cyrillic, cyr)
  ].filter(Boolean)
  return {
    source: 'catalog',
    docId: `catalog/${m.makeSlug}/${m.modelSlug}`,
    lang,
    title: name,
    url: `/cars/${m.makeSlug}/${m.modelSlug}`,
    body: body.join('\n\n')
  }
}

function makeDoc(
  make: CatalogMakeInput,
  own: CatalogModelInput[],
  lang: AiLang,
  cyrillic: CatalogCyrillicInput | undefined
): CorpusDoc {
  const t = CATALOG_TEXT[lang]
  const list = own.slice(0, MAX_MODELS_LISTED).map(m => m.modelName)
  const body = [
    t.make(make.makeName),
    cyrillicLine(t.cyrillic, cyrillicMakeNames(cyrillic, lang)),
    `${t.models}: ${list.join(', ')}.`
  ].filter(Boolean)
  return {
    source: 'catalog',
    docId: `catalog/${make.makeSlug}`,
    lang,
    title: make.makeName,
    url: `/cars/${make.makeSlug}`,
    body: body.join('\n\n')
  }
}

/**
 * One doc per model and language (`catalog/<make>/<model>` -> `/cars/<make>/<model>`) and one per make
 * (`catalog/<make>` -> `/cars/<make>`). Only models in `models` (those with a page) are described. No counts or years in the
 * text: it changes with every registry refresh and would re-embed the whole catalog. The ua / ru docs also carry the Cyrillic
 * make name ("Фольксваген Golf"), which the Latin catalog names do not contain.
 */
export function catalogDocs(
  makes: CatalogMakeInput[],
  models: CatalogModelInput[],
  aliases: CatalogAliasInput[],
  cyrillic: CatalogCyrillicInput[] = []
): CorpusDoc[] {
  const cyrillicOf = new Map(cyrillic.map(c => [c.makeSlug, c]))
  const aliasesOf = new Map<string, CatalogAliasInput[]>()
  for (const a of aliases) {
    const key = `${a.makeSlug}/${a.modelSlug}`
    aliasesOf.set(key, [...(aliasesOf.get(key) ?? []), a])
  }
  const docs: CorpusDoc[] = []
  for (const m of models) {
    const spellings = aliasSpellings(
      `${m.makeName} ${m.modelName}`,
      aliasesOf.get(`${m.makeSlug}/${m.modelSlug}`) ?? []
    )
    for (const lang of AI_LANGS) docs.push(modelDoc(m, lang, spellings, cyrillicOf.get(m.makeSlug)))
  }
  const byMake = new Map<string, CatalogModelInput[]>()
  for (const m of [...models].sort((a, b) => a.rank - b.rank))
    byMake.set(m.makeSlug, [...(byMake.get(m.makeSlug) ?? []), m])
  for (const make of makes) {
    const own = byMake.get(make.makeSlug)
    if (!own?.length) continue
    for (const lang of AI_LANGS) docs.push(makeDoc(make, own, lang, cyrillicOf.get(make.makeSlug)))
  }
  return docs
}

// ---------------------------------------------------------------- recalls

export type RecallTarget = { makeSlug: string; modelSlug: string; makeName: string; modelName: string; n: number }
export type TextRow = { textHash: string; lang: string; text: string; quality: string | null; translatedAt: Date }

/** `hash|lang` -> best text: a `reviewed` row beats a machine one, then the newest (same rule as the recall services). */
export function bestTexts(rows: TextRow[]): Map<string, string> {
  const rank = (r: TextRow): number => (r.quality === 'reviewed' ? 2 : 1) * 1e13 + r.translatedAt.getTime()
  const best = new Map<string, { text: string; rank: number }>()
  for (const r of rows) {
    const key = `${r.textHash}|${r.lang}`
    const cur = best.get(key)
    if (!cur || rank(r) > cur.rank) best.set(key, { text: r.text, rank: rank(r) })
  }
  return new Map([...best].map(([k, v]) => [k, v.text]))
}

/**
 * RDW campaign text per language: defect / consequences / remedy, each present field translated. A language with a gap in any
 * present field is left out (never a half-translated or Dutch body).
 */
export function rdwBodies(
  r: { defect: string | null; consequences: string | null; remedy: string | null },
  best: Map<string, string>
): Partial<Record<AiLang, string>> {
  const fields = [r.defect, r.consequences, r.remedy].map(f => f?.trim() || null)
  const out: Partial<Record<AiLang, string>> = {}
  for (const lang of AI_LANGS) {
    const labels = RDW_FIELDS[lang]
    const lines: string[] = []
    let complete = true
    fields.forEach((field, i) => {
      if (!field) return
      const text = best.get(`${recallTextHash(field)}|${TEXT_LANG[lang]}`)
      if (text) lines.push(`${labels[i]}: ${text.trim()}`)
      else complete = false
    })
    if (complete && lines.length > 0) out[lang] = lines.join('\n\n')
  }
  return out
}

/** Transport Canada text: `en` is the original, `ua` / `ru` need every section translated. */
export function caBodies(comment: string | null, best: Map<string, string>): Partial<Record<AiLang, string>> {
  const sections = splitCaText(comment ?? '')
  if (sections.length === 0) return {}
  const out: Partial<Record<AiLang, string>> = { en: joinCaText(sections, 'en') }
  for (const lang of ['ua', 'ru'] as const) {
    const picked = sections.map(s => best.get(`${recallTextHash(s.body)}|${TEXT_LANG[lang]}`))
    if (picked.some(p => !p)) continue
    out[lang] = joinCaText(
      sections.map((s, i) => ({ label: s.label, body: picked[i]!.trim() })),
      lang
    )
  }
  return out
}

/**
 * One doc per language that has a body. `docId` = `recall/<market>/<id>`; the card links to the recall section of the most
 * common covered model that has a page (`?section=recalls` mounts the `LazySection` and scrolls to it). No target = no docs.
 */
export function recallDocs(
  market: 'rdw' | 'ca',
  id: string,
  targets: RecallTarget[],
  bodies: Partial<Record<AiLang, string>>
): CorpusDoc[] {
  const sorted = [...targets].sort(
    (a, b) => b.n - a.n || `${a.makeSlug}/${a.modelSlug}`.localeCompare(`${b.makeSlug}/${b.modelSlug}`)
  )
  const top = sorted[0]
  if (!top) return []
  const names = sorted.slice(0, MAX_MODELS_LISTED).map(m => `${m.makeName} ${m.modelName}`)
  const docs: CorpusDoc[] = []
  for (const lang of AI_LANGS) {
    const body = bodies[lang]
    if (!body) continue
    const t = RECALL_TEXT[lang]
    docs.push({
      source: 'recall',
      docId: `recall/${market}/${id}`,
      lang,
      title: `${t.recall} ${names.slice(0, 3).join(', ')}`,
      url: `/cars/${top.makeSlug}/${top.modelSlug}?section=recalls`,
      models: sorted.map(m => `${m.makeSlug}/${m.modelSlug}`).sort(),
      body: `${t.market}: ${t[market]}\n\n${t.models}: ${names.join(', ')}\n\n${body}`
    })
  }
  return docs
}

// ---------------------------------------------------------------- loaders

export async function loadCatalogDocs(db: Db): Promise<CorpusDoc[]> {
  const [makes, models, aliases, cyrillic] = await Promise.all([
    db.select({ makeSlug: catalogMake.makeSlug, makeName: catalogMake.makeName }).from(catalogMake),
    db
      .select({
        makeSlug: catalogModel.makeSlug,
        modelSlug: catalogModel.modelSlug,
        makeName: catalogModel.makeName,
        modelName: catalogModel.modelName,
        rank: catalogModel.rank
      })
      .from(catalogModel),
    db
      .select({
        brand: catalogAlias.brand,
        model: catalogAlias.model,
        makeSlug: catalogAlias.makeSlug,
        modelSlug: catalogAlias.modelSlug
      })
      .from(catalogAlias),
    db
      .select({
        makeSlug: brandPronunciation.brandSlug,
        ua: sql<string | null>`max(${brandPronunciation.respell}) filter (where ${brandPronunciation.lang} = 'ua')`,
        ru: sql<string | null>`max(${brandPronunciation.respell}) filter (where ${brandPronunciation.lang} = 'ru')`
      })
      .from(brandPronunciation)
      .groupBy(brandPronunciation.brandSlug)
  ])
  return catalogDocs(makes, models, aliases, cyrillic)
}

/** Recall id -> the catalog models it covers (one entry per model: Canadian rows repeat per model year). */
function groupTargets(rows: (RecallTarget & { key: string })[]): Map<string, RecallTarget[]> {
  const out = new Map<string, RecallTarget[]>()
  for (const { key, ...target } of rows) {
    const list = out.get(key) ?? []
    if (!list.some(t => t.makeSlug === target.makeSlug && t.modelSlug === target.modelSlug)) list.push(target)
    out.set(key, list)
  }
  return out
}

// A recall model row names a make / model by registry key (`alfaromeo`); the catalog slug may carry a hyphen (`alfa-romeo`).
const onCatalog = (makeKey: unknown, modelKey: unknown): SQL =>
  sql`replace(${catalogModel.makeSlug}, '-', '') = ${makeKey} and ${catalogModel.modelSlug} = ${modelKey}`

const catalogCols = {
  makeSlug: catalogModel.makeSlug,
  modelSlug: catalogModel.modelSlug,
  makeName: catalogModel.makeName,
  modelName: catalogModel.modelName,
  n: catalogModel.n
}

/** RDW and Transport Canada campaigns, in every language their text exists in. NHTSA is live (no table), MOT reasons have no ua / ru text. */
export async function loadRecallDocs(db: Db): Promise<CorpusDoc[]> {
  const best = bestTexts(await db.select().from(rdwRecallTexts))
  const docs: CorpusDoc[] = []

  const rdwTargets = groupTargets(
    await db
      .select({ key: rdwRecallModels.referenceCode, ...catalogCols })
      .from(rdwRecallModels)
      .innerJoin(catalogModel, onCatalog(rdwRecallModels.makeKey, rdwRecallModels.modelKey))
  )
  for (const r of await db.select().from(rdwRecalls)) {
    docs.push(...recallDocs('rdw', r.referenceCode, rdwTargets.get(r.referenceCode) ?? [], rdwBodies(r, best)))
  }

  const caTargets = groupTargets(
    await db
      .select({ key: caRecallModels.recallNumber, ...catalogCols })
      .from(caRecallModels)
      .innerJoin(catalogModel, onCatalog(caRecallModels.makeKey, caRecallModels.modelKey))
  )
  for (const r of await db.select().from(caRecalls)) {
    docs.push(...recallDocs('ca', r.recallNumber, caTargets.get(r.recallNumber) ?? [], caBodies(r.comment, best)))
  }
  return docs
}

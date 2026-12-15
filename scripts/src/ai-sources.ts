/**
 * Database-backed sources of the AI corpus (A2c): the model catalog (`catalog`), recall campaigns (`recall`) and UK MOT common
 * faults (`mot`, A5b). The text
 * building is pure (unit-tested); the loaders only read `registry.*` and return `CorpusDoc`s for `ai-index.ts`.
 *
 * Cross-language rule (docs/ai-chat-plan.md "Embedder"): a ua query does not reliably find an en passage, so every doc is one
 * row per language and a recall is indexed in a language only when its text exists in that language (the stored NLLB
 * translations, `registry.rdw_recall_texts`; Transport Canada's own English counts for `en`). Raw nl / en text is never
 * indexed under `ua` / `ru`. Recalls whose model has no catalog page are skipped (the card would have no link).
 */
import {
  motBaseline,
  motIssues,
  motKeys,
  motReasons,
  motStats,
  caRecallModels,
  caRecalls,
  catalogAlias,
  brandPronunciation,
  catalogMake,
  catalogModel,
  fiVehicleStats,
  fuelRealWorld,
  rdwRecallModels,
  rdwRecalls,
  rdwRecallTexts,
  recallTextHash,
  type Db,
  type MotCounts
} from '@carplates/db'
import {
  buildFuelRealOverview,
  fiOldShare,
  fuelRealYearRows,
  joinCaText,
  makeKey,
  matchFiModel,
  matchModelRows,
  vdbRelatedMakeKeys,
  type FiLongevity,
  type FiReferenceRow,
  type FuelRealYearRow,
  MOT_BAND_EDGES_KM,
  MOT_GROUP_CODES,
  MOT_MIN_BAND_TESTS,
  mergeIssueRows,
  motFamilyOf,
  motReasonLabel,
  splitCaText,
  vdbCandidateKeys,
  type MotFamilyKey
} from '@carplates/shared'
import { eq, sql, type SQL } from 'drizzle-orm'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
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

// ------------------------------------------------ real-world fuel and Finnish facts

/** What the docs say about a model beyond its names: OBFCM per-year rows and the Finnish old-age share. */
export type CatalogFacts = {
  /** `<make>/<model>` catalog path -> per-year OBFCM rows of that model. */
  fuel: ReadonlyMap<string, readonly FuelRealYearRow[]>
  /** `<make>/<model>` -> Finnish old-age share. */
  finland: ReadonlyMap<string, FiLongevity>
  /** make slug -> brand-level real vs label gap (percent), from `buildFuelRealOverview`. */
  brandGap: ReadonlyMap<string, number>
}

const FACT_TEXT = {
  ua: {
    petrol: 'бензин',
    diesel: 'дизель',
    other: 'інше паливо',
    real: 'Реальна витрата пального в Європі (OBFCM)',
    above: 'вище',
    below: 'нижче',
    label: 'від заявленої',
    phev: 'плагін-гібрид: у реальному використанні їздить на електриці близько',
    brand: 'Реальна витрата пального моделей марки в середньому',
    brandTail: 'від заявленої (дані ЄС)',
    fi: (pct: string) =>
      `Фінляндія: ${pct} авто цієї моделі віком 5-24 роки досі на дорозі у віці 15+ років (довговічність).`
  },
  ru: {
    petrol: 'бензин',
    diesel: 'дизель',
    other: 'другое топливо',
    real: 'Реальный расход топлива в Европе (OBFCM)',
    above: 'выше',
    below: 'ниже',
    label: 'заявленного',
    phev: 'плагин-гибрид: в реальной эксплуатации ездит на электричестве около',
    brand: 'Реальный расход топлива моделей марки в среднем',
    brandTail: 'заявленного (данные ЕС)',
    fi: (pct: string) =>
      `Финляндия: ${pct} авто этой модели возрастом 5-24 года до сих пор на дороге в возрасте 15+ лет (долговечность).`
  },
  en: {
    petrol: 'petrol',
    diesel: 'diesel',
    other: 'other fuel',
    real: 'Real-world fuel use in Europe (OBFCM)',
    above: 'above',
    below: 'below',
    label: 'the official figure',
    phev: 'plug-in hybrid: drives on electricity about',
    brand: "Real-world fuel use of the make's models is on average",
    brandTail: 'the official figure (EU data)',
    fi: (pct: string) =>
      `Finland: ${pct} of this model's cars first used 5-24 years ago are still on the road at 15 or more years old (longevity).`
  }
} as const satisfies Record<AiLang, unknown>

/** `Map.groupBy` (the scripts lib target predates it). */
function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>()
  for (const item of items) {
    const list = out.get(key(item))
    if (list) list.push(item)
    else out.set(key(item), [item])
  }
  return out
}

const decimal = (v: number, lang: AiLang): string => (lang === 'en' ? String(v) : String(v).replace('.', ','))
const wholePct = (v: number, lang: AiLang): string => `${decimal(Math.round(Math.abs(v)), lang)}%`

/** n-weighted mean over the rows that have the value. */
const weighted = (
  rows: readonly FuelRealYearRow[],
  pick: (r: FuelRealYearRow) => number | null | undefined
): number | null => {
  let sum = 0
  let weight = 0
  for (const r of rows) {
    const v = pick(r)
    if (v == null) continue
    sum += v * r.n
    weight += r.n
  }
  return weight === 0 ? null : sum / weight
}

/**
 * Lines for a model doc: real l/100 km per fuel and its gap to the label (rounded, so a re-ingest rarely changes the text),
 * the PHEV electric share, and the Finnish old-age share. Samples under 30 cars are left out; [] when nothing is known.
 */
export function realWorldFacts(
  rows: readonly FuelRealYearRow[],
  finland: FiLongevity | undefined,
  lang: AiLang
): string[] {
  const t = FACT_TEXT[lang]
  const parts: string[] = []
  const solid = rows.filter(r => !r.small)
  for (const fuel of ['petrol', 'diesel', 'other'] as const) {
    const group = solid.filter(r => r.fuelCategory === fuel && r.powertrain !== 'phev' && r.rwL100P50 != null)
    const real = weighted(group, r => r.rwL100P50)
    if (real == null) continue
    const gap = weighted(group, r => r.gapPctP50)
    const gapText =
      gap == null || Math.round(gap) === 0 ? '' : ` (${wholePct(gap, lang)} ${gap > 0 ? t.above : t.below} ${t.label})`
    parts.push(`${t[fuel]} ${decimal(Math.round(real * 10) / 10, lang)} l/100 km${gapText}`)
  }
  const share = weighted(
    solid.filter(r => r.powertrain === 'phev'),
    r => r.edsPctP50
  )
  if (share != null) parts.push(`${t.phev} ${wholePct(share, lang)}`)
  const out: string[] = []
  if (parts.length > 0) out.push(`${t.real}: ${parts.join('; ')}.`)
  if (finland) out.push(t.fi(wholePct(finland.share * 100, lang)))
  return out
}

/** The make doc's real-world line (brand roll-up), or ''. */
export function brandFuelFact(gap: number | undefined, lang: AiLang): string {
  if (gap == null || Math.round(gap) === 0) return ''
  const t = FACT_TEXT[lang]
  return `${t.brand} ${wholePct(gap, lang)} ${gap > 0 ? t.above : t.below} ${t.brandTail}.`
}

const cyrillicLine = (label: string, names: string[]): string =>
  names.length > 0 ? `${label}: ${names.join(', ')}.` : ''

function modelDoc(
  m: CatalogModelInput,
  lang: AiLang,
  spellings: string[],
  cyrillic: CatalogCyrillicInput | undefined,
  facts: string[] = []
): CorpusDoc {
  const t = CATALOG_TEXT[lang]
  const name = `${m.makeName} ${m.modelName}`
  const cyr = cyrillicMakeNames(cyrillic, lang).map(c => `${c} ${m.modelName}`)
  const body = [
    t.model(name),
    spellings.length > 0 ? `${t.aliases}: ${spellings.join(', ')}.` : '',
    cyrillicLine(t.cyrillic, cyr),
    ...facts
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
  cyrillic: CatalogCyrillicInput | undefined,
  fact = ''
): CorpusDoc {
  const t = CATALOG_TEXT[lang]
  const list = own.slice(0, MAX_MODELS_LISTED).map(m => m.modelName)
  const body = [
    t.make(make.makeName),
    cyrillicLine(t.cyrillic, cyrillicMakeNames(cyrillic, lang)),
    `${t.models}: ${list.join(', ')}.`,
    fact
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
 * make name ("Фольксваген Golf"), which the Latin catalog names do not contain. `facts` (OBFCM real-world fuel, Finnish
 * old-age share) add rounded lines per model and one per make (`realWorldFacts`); they move only on a yearly / quarterly ingest.
 */
export function catalogDocs(
  makes: CatalogMakeInput[],
  models: CatalogModelInput[],
  aliases: CatalogAliasInput[],
  cyrillic: CatalogCyrillicInput[] = [],
  facts?: CatalogFacts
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
    const path = `${m.makeSlug}/${m.modelSlug}`
    for (const lang of AI_LANGS)
      docs.push(
        modelDoc(
          m,
          lang,
          spellings,
          cyrillicOf.get(m.makeSlug),
          realWorldFacts(facts?.fuel.get(path) ?? [], facts?.finland.get(path), lang)
        )
      )
  }
  const byMake = new Map<string, CatalogModelInput[]>()
  for (const m of [...models].sort((a, b) => a.rank - b.rank))
    byMake.set(m.makeSlug, [...(byMake.get(m.makeSlug) ?? []), m])
  for (const make of makes) {
    const own = byMake.get(make.makeSlug)
    if (!own?.length) continue
    for (const lang of AI_LANGS)
      docs.push(
        makeDoc(make, own, lang, cyrillicOf.get(make.makeSlug), brandFuelFact(facts?.brandGap.get(make.makeSlug), lang))
      )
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

/** Real-world fuel and Finnish facts of the catalog models (read-only; a model with no match simply has none). */
export async function loadCatalogFacts(db: Db, models: readonly CatalogModelInput[]): Promise<CatalogFacts> {
  const [fuelRows, fiRows] = await Promise.all([
    db.select().from(fuelRealWorld),
    db
      .select({
        makeKey: fiVehicleStats.makeKey,
        modelKey: fiVehicleStats.modelKey,
        make: fiVehicleStats.make,
        model: fiVehicleStats.model,
        firstUseYear: fiVehicleStats.firstUseYear,
        n: fiVehicleStats.n,
        sourceDate: fiVehicleStats.sourceDate
      })
      .from(fiVehicleStats)
      .where(eq(fiVehicleStats.kind, 'car'))
  ])
  const fuelByMake = groupBy(fuelRows, r => r.makeKey)
  const fiByMake = groupBy(fiRows, r => r.makeKey)
  const sourceYear = Number(fiRows.reduce((max, r) => (r.sourceDate > max ? r.sourceDate : max), '1970').slice(0, 4))
  const keyOfMake = (m: CatalogModelInput): string => makeKey(m.makeName) ?? m.makeSlug.replaceAll('-', '')

  const fuel = new Map<string, readonly FuelRealYearRow[]>()
  const finland = new Map<string, FiLongevity>()
  for (const m of models) {
    const path = `${m.makeSlug}/${m.modelSlug}`
    const mk = keyOfMake(m)
    const matched = matchModelRows(fuelByMake.get(mk) ?? [], m.modelSlug)
    if (matched.length > 0) fuel.set(path, fuelRealYearRows(matched))

    const related = vdbRelatedMakeKeys(mk, m.modelName).flatMap(k => fiByMake.get(k) ?? [])
    const distinct = [...groupBy(related, r => `${r.makeKey}|${r.modelKey}`).values()].map(
      g => ({ ...g[0]!, kind: 'car', aliases: [] as string[] }) satisfies FiReferenceRow
    )
    const found = matchFiModel(distinct, mk, m.modelName)
    if (!found) continue
    const own = related.filter(r => r.makeKey === found.row.makeKey && r.modelKey === found.row.modelKey)
    const byYear = [...groupBy(own, r => r.firstUseYear)].map(([year, g]) => ({
      year,
      n: g.reduce((sum, r) => sum + r.n, 0)
    }))
    const share = fiOldShare(byYear, sourceYear)
    if (share) finland.set(path, share)
  }

  const slugOfMake = new Map(models.map(m => [keyOfMake(m), m.makeSlug]))
  const brandGap = new Map<string, number>()
  for (const b of buildFuelRealOverview(fuelRows).brands) {
    const slug = slugOfMake.get(makeKey(b.make) ?? '')
    if (slug && b.gapPctP50 != null) brandGap.set(slug, b.gapPctP50)
  }
  return { fuel, finland, brandGap }
}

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
  return catalogDocs(makes, models, aliases, cyrillic, await loadCatalogFacts(db, models))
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

// ---------------------------------------------------------------- UK MOT common faults (A5b)

const MOT_TOP_GROUPS = 3
const MOT_TOP_REASONS = 3

const MOT_TEXT = {
  ua: {
    head: 'Поширені несправності за британськими техоглядами MOT цієї моделі',
    band: (label: string) => `Пробіг ${label} тис. км`,
    failed: 'не пройшли',
    average: 'середнє по Великій Британії',
    dangerous: 'Небезпечних',
    groups: 'Найчастіше',
    reasons: 'Найчастіші причини'
  },
  ru: {
    head: 'Распространённые неисправности по британским техосмотрам MOT этой модели',
    band: (label: string) => `Пробег ${label} тыс. км`,
    failed: 'не прошли',
    average: 'среднее по Великобритании',
    dangerous: 'Опасных',
    groups: 'Чаще всего',
    reasons: 'Частые причины'
  },
  en: {
    head: 'Common faults in UK inspections of this model',
    band: (label: string) => `Mileage ${label} thousand km`,
    failed: 'failed',
    average: 'UK average',
    dangerous: 'Dangerous',
    groups: 'Most often',
    reasons: 'Top reasons'
  }
} as const satisfies Record<AiLang, unknown>

/** One mileage band of one model: `stats` = fails over all model years, `issues` = the group / reason counts of `mot_issues`. */
export type MotBandInput = {
  band: number
  /** Tests / fails of the band (`mot_stats`, summed over model years). */
  tests: number
  fails: number
  /** `mot_issues`: tests of the band, tests with a dangerous item, `[fails, advisories]` per group / reason code. */
  issueTests: number
  dangerous: number
  groups: MotCounts
  reasons: MotCounts
}
export type MotModelInput = {
  makeSlug: string
  modelSlug: string
  makeName: string
  modelName: string
  bands: MotBandInput[]
}
/** UK average per band (`mot_baseline`): tests and fails. */
export type MotBaselineInput = { band: number; tests: number; fails: number }
/** Group names per corpus language (`mot.group.<code>` of the web dictionaries) and DVSA's English wording per reason code. */
export type MotNames = { groups: Record<AiLang, Record<string, string>>; failText: ReadonlyMap<string, string> }

/** "23" / "4,5": one decimal below 10 %, none above (as `formatShare` in the web app); ua / ru write a decimal comma. */
export function motPercent(share: number, lang: AiLang): string {
  const pct = share * 100
  const oneDecimal = pct.toFixed(1)
  const text = Number(oneDecimal) < 10 ? oneDecimal : String(Math.round(pct))
  return `${lang === 'en' ? text : text.replace('.', ',')}%`
}

/** Band caption in thousand km: "100-150", "250+" (ASCII hyphen: it is user-visible text). */
export function motBandCaption(edgesKm: readonly number[], band: number): string {
  const from = (edgesKm[band] ?? 0) / 1000
  const to = edgesKm[band + 1]
  return to === undefined ? `${from}+` : `${from}-${to / 1000}`
}

/** Codes with at least one fail, most failed first (ties by code, so the text is stable between runs). */
function topByFails(counts: MotCounts, skip: (code: string) => boolean = () => false): [string, number][] {
  return Object.entries(counts)
    .filter(([code, [fails]]) => fails > 0 && !skip(code))
    .map(([code, [fails]]): [string, number] => [code, fails])
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/**
 * The text of one model x band chunk (A5a grain B, measured): `<head>. <band>: failed X% (UK average Y%). Dangerous Z%. Most often:
 * <3 groups with share>. Top reasons: <3 reasons with share>.` A reason without a translation is left out of ua / ru (never raw
 * English there; the next translated one takes its place), and en falls back to DVSA's own wording. The group "other" is no hint.
 */
export function motBandBody(
  band: MotBandInput,
  baseline: MotBaselineInput | undefined,
  names: MotNames,
  lang: AiLang,
  edgesKm: readonly number[] = MOT_BAND_EDGES_KM.car
): string {
  const t = MOT_TEXT[lang]
  const average =
    baseline && baseline.tests > 0 ? ` (${t.average} ${motPercent(baseline.fails / baseline.tests, lang)})` : ''
  const lines = [
    `${t.head}.`,
    `${t.band(motBandCaption(edgesKm, band.band))}: ${t.failed} ${motPercent(band.fails / band.tests, lang)}${average}.`,
    band.dangerous > 0 ? `${t.dangerous} ${motPercent(band.dangerous / band.issueTests, lang)}.` : ''
  ]
  const groups = topByFails(band.groups, code => code === 'other' || !names.groups[lang][code])
    .slice(0, MOT_TOP_GROUPS)
    .map(([code, fails]) => `${names.groups[lang][code]} ${motPercent(fails / band.issueTests, lang)}`)
  if (groups.length > 0) lines.push(`${t.groups}: ${groups.join(', ')}.`)
  const reasons = topByFails(band.reasons)
    .flatMap(([code, fails]) => {
      const label =
        motReasonLabel(code, lang) ??
        (lang === 'en'
          ? names.failText
              .get(code)
              ?.trim()
              .replace(/[.;]+$/, '')
          : undefined)
      return label ? [`${label} ${motPercent(fails / band.issueTests, lang)}`] : []
    })
    .slice(0, MOT_TOP_REASONS)
  if (reasons.length > 0) lines.push(`${t.reasons}: ${reasons.join('; ')}.`)
  return lines.filter(Boolean).join(' ')
}

/**
 * One doc per model, band and language (`mot/<make>/<model>/b<i>`), kind car and models with a page only. Only bands with at least
 * `MOT_MIN_BAND_TESTS` tests (the API shows "not enough data" below it). The card opens the band tab of the faults section; the
 * chunk's `models` is the one model, so a later query can be scoped to it (A5c).
 */
export function motDocs(model: MotModelInput, baseline: readonly MotBaselineInput[], names: MotNames): CorpusDoc[] {
  const docs: CorpusDoc[] = []
  const title = `${model.makeName} ${model.modelName}`
  const key = `${model.makeSlug}/${model.modelSlug}`
  for (const band of [...model.bands].sort((a, b) => a.band - b.band)) {
    if (band.tests < MOT_MIN_BAND_TESTS || band.issueTests < MOT_MIN_BAND_TESTS) continue
    const base = baseline.find(b => b.band === band.band)
    for (const lang of AI_LANGS) {
      docs.push({
        source: 'mot',
        docId: `mot/${key}/b${band.band}`,
        lang,
        title,
        url: `/cars/${key}?section=faults&tab=b${band.band}`,
        models: [key],
        body: motBandBody(band, base, names, lang)
      })
    }
  }
  return docs
}

const I18N_DIR = fileURLToPath(new URL('../../apps/web/src/i18n/', import.meta.url))
const I18N_FILE: Record<AiLang, string> = { ua: 'ua.json', ru: 'ru.json', en: 'en.json' }

/** `mot.group.<code>` of one web dictionary: the same names the faults section shows, never a second copy. */
async function readGroupNames(lang: AiLang): Promise<Record<string, string>> {
  const dict = z.record(z.string(), z.unknown()).parse(JSON.parse(await readFile(I18N_DIR + I18N_FILE[lang], 'utf8')))
  const out: Record<string, string> = {}
  for (const code of MOT_GROUP_CODES) {
    const name = dict[`mot.group.${code}`]
    if (typeof name === 'string' && name.trim()) out[code] = name.trim()
  }
  return out
}

/**
 * The stored MOT keys of a catalog model that has no key of its own: DVSA's 2024+ files put the trim in the model ("EV6 GT-LINE",
 * "EV6 AIR"), so the model is every key of the make that starts with its name (the API's prefix match, `motFamilyOf`). Empty when none.
 */
export function motTrimFamily(keys: readonly MotFamilyKey[], makeKey: string, modelName: string): string[] {
  const direct = vdbCandidateKeys(makeKey, modelName)[0]?.key
  if (!direct) return []
  const biggest = keys
    .filter(k => k.makeKey === makeKey && k.modelKey.startsWith(direct))
    .toSorted((a, b) => b.tests - a.tests)[0]
  return biggest ? motFamilyOf(keys, biggest, direct).map(k => k.modelKey) : []
}

const sum = <K extends string>(rows: readonly Record<K, number>[], key: K): number =>
  rows.reduce((a, r) => a + r[key], 0)

export async function loadMotDocs(db: Db): Promise<CorpusDoc[]> {
  const [models, issues, stats, baselineRows, reasons, ua, ru, en, keyRows] = await Promise.all([
    db
      .select({
        makeSlug: catalogModel.makeSlug,
        modelSlug: catalogModel.modelSlug,
        makeName: catalogModel.makeName,
        modelName: catalogModel.modelName
      })
      .from(catalogModel),
    db.select().from(motIssues).where(eq(motIssues.kind, 'car')),
    db
      .select({
        makeKey: motStats.makeKey,
        modelKey: motStats.modelKey,
        band: motStats.band,
        tests: sql<number>`sum(${motStats.tests})::int`,
        fails: sql<number>`sum(${motStats.fails})::int`
      })
      .from(motStats)
      .where(eq(motStats.kind, 'car'))
      .groupBy(motStats.makeKey, motStats.modelKey, motStats.band),
    db
      .select({ band: motBaseline.band, tests: motBaseline.tests, fails: motBaseline.fails })
      .from(motBaseline)
      .where(eq(motBaseline.kind, 'car')),
    db.select({ code: motReasons.code, failText: motReasons.failText }).from(motReasons),
    readGroupNames('ua'),
    readGroupNames('ru'),
    readGroupNames('en'),
    db
      .select({
        kind: motKeys.kind,
        makeKey: motKeys.makeKey,
        modelKey: motKeys.modelKey,
        model: motKeys.model,
        tests: motKeys.tests
      })
      .from(motKeys)
      .where(eq(motKeys.kind, 'car'))
  ])
  const names: MotNames = { groups: { ua, ru, en }, failText: new Map(reasons.map(r => [r.code, r.failText])) }

  const statsOf = new Map(stats.map(s => [`${s.makeKey}/${s.modelKey}/${s.band}`, s]))
  const issuesOf = new Map<string, typeof issues>()
  for (const i of issues)
    issuesOf.set(`${i.makeKey}/${i.modelKey}`, [...(issuesOf.get(`${i.makeKey}/${i.modelKey}`) ?? []), i])

  const docs: CorpusDoc[] = []
  for (const m of models) {
    // The registry key of a catalog slug (`alfa-romeo` -> `alfaromeo`), the same join as the recall loader; an exact key only
    // (trim families that DVSA splits, "EV6 GT-LINE", are pooled by the API at request time and are not covered here).
    const makeKey = m.makeSlug.replaceAll('-', '')
    const exact = issuesOf.get(`${makeKey}/${m.modelSlug}`)
    // No exact key: pool the trim family ("EV6 GT-LINE" + "EV6 AIR" = EV6), the API's rule (A5c2b).
    const family = exact ? [m.modelSlug] : motTrimFamily(keyRows, makeKey, m.modelName)
    const rows = exact ?? mergeIssueRows(family.flatMap(k => issuesOf.get(`${makeKey}/${k}`) ?? []))
    if (rows.length === 0) continue
    const bands = rows.flatMap((i): MotBandInput[] => {
      const parts = family.flatMap(k => statsOf.get(`${makeKey}/${k}/${i.band}`) ?? [])
      const s = parts.length > 0 ? { tests: sum(parts, 'tests'), fails: sum(parts, 'fails') } : undefined
      return s
        ? [
            {
              band: i.band,
              tests: s.tests,
              fails: s.fails,
              issueTests: i.tests,
              dangerous: i.dangerous,
              groups: i.groups,
              reasons: i.reasons
            }
          ]
        : []
    })
    docs.push(...motDocs({ ...m, bands }, baselineRows, names))
  }
  return docs
}

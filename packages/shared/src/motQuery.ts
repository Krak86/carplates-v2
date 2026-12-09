import { motBandOf, MILES_TO_KM } from './mot.js'

/**
 * Query side of the `mot` vector source (A5c): a free-text question like "Golf 200 тис пробіг гальма" is split into the model
 * (`<make>/<model>` keys), the mileage (km, then the MOT band) and the symptom words. Vectors are weak on numbers and bands
 * (A5a: model right 10/10, band 0-6/10), so model and band become a filter and only the symptom words go to the embedder.
 * Pure: the model names come in as a lexicon built by the API from the catalog and the `mot` documents.
 */

/** One model the `mot` index covers, with every spelling a user may type (make names include the ua / ru respelling). */
export type MotLexiconEntry = {
  /** `<make>/<model>` catalog slugs, the key of `ai_chunks.models`. */
  key: string
  makeNames: readonly string[]
  modelNames: readonly string[]
}

export type MotLexicon = {
  /** Alphanumeric run (`land cruiser` -> `landcruiser`) -> the model keys with that name. */
  models: ReadonlyMap<string, readonly string[]>
  /** {@link motSkeleton} of every model name -> the model keys: the match for a name typed in Cyrillic ("Гольф"). */
  skeletons: ReadonlyMap<string, readonly string[]>
  /** Alphanumeric run -> make slugs. */
  makes: ReadonlyMap<string, ReadonlySet<string>>
  /** {@link motSkeleton} of every make name of {@link MAKE_SKELETON_MIN} characters or more -> make slugs ("Нісан" = Nissan). */
  makeSkeletons: ReadonlyMap<string, ReadonlySet<string>>
}

export type MotQueryParse = {
  /** Models the query names (one, or several when different makes share a model name); empty = no known model. */
  models: string[]
  /** Mileage in km found in the text, null when none. */
  km: number | null
  /** MOT band (car edges) of `km`, null without mileage. */
  band: number | null
  /** The query without model, make and mileage words: what the embedder gets. Empty when nothing is left. */
  symptoms: string
}

/** A model name this short (or shorter) is only read as a model when its make is in the query too ("up", "i3", "ka"). */
const SHORT_MODEL_KEY = 3
/** A make is matched by sound only from this skeleton length up (a short skeleton would swallow ordinary words). */
const MAKE_SKELETON_MIN = 4
/** Longest run of words tried as one make or model name ("land cruiser prado", "3 series"). */
const MAX_RUN_WORDS = 4
/** Mileage outside this range is a typo or not a mileage at all. */
const MIN_KM = 1000
const MAX_KM = 1_000_000
/** A bare number (no "k" / unit) counts as mileage from here up; below it a number is a year, an engine size or a price. */
const BARE_MILEAGE_MIN = 10_000

type Span = { start: number; end: number }

const fold = (word: string): string =>
  word
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[́'’ʼ`]/g, '')

const WORD = /[\p{L}\p{N}]+/gu

/** Lower-cased, accent- and apostrophe-free alphanumeric key of a name: `Land Cruiser` -> `landcruiser`. */
export function motNameKey(name: string): string {
  return (name.match(WORD) ?? []).map(fold).join('')
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'e',
  ж: 'J',
  з: 's',
  и: 'i',
  і: 'i',
  ї: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'k',
  ц: 's',
  ч: 'C',
  ш: 'S',
  щ: 'S',
  ы: 'i',
  э: 'e',
  ю: 'u',
  я: 'a',
  ь: '',
  ъ: ''
}

/**
 * Sound-alike key of a model name, the same for a Latin spelling and its Cyrillic respelling ("Golf" / "Гольф" -> `g_lf`,
 * "Land Cruiser" / "Ленд Крузер" -> `l_ndkr_s_r`): Cyrillic is transliterated, then c/k/q, s/z, v/w, g/h are merged, digraphs
 * (sh ch zh kh ph) are one sound, double letters are one, and a vowel run is one `_` (its spelling differs most between
 * languages, but dropping vowels outright made "скрип" read as Scorpio). Digits stay. Input is a {@link motNameKey}.
 */
export function motSkeleton(key: string, softC: 's' | 'C' = 's'): string {
  const latin = [...key]
    .map(ch => CYRILLIC_TO_LATIN[ch] ?? ch)
    .join('')
    // A leading Latin j is the Cyrillic дж ("Juke" / "Джук"), a final Latin e after a consonant is silent.
    .replace(/^j(?=[aeiou])/, 'dJ')
    .replace(/(?<=[^aeiouyd])e$/, '')
  return latin
    .replace(/sh/g, 'S')
    .replace(/ch/g, 'C')
    .replace(/zh/g, 'J')
    .replace(/kh/g, 'K')
    .replace(/ph/g, 'f')
    .replace(/c(?=[eiy])/g, softC)
    .replace(/[cqx]/g, 'k')
    .replace(/[zh]/g, m => (m === 'z' ? 's' : ''))
    .replace(/w/g, 'v')
    .replace(/[aeiouyj]+/g, '_')
    .replace(/(.)\1+/g, '$1')
}

const HAS_CYRILLIC = /\p{Script=Cyrillic}/u

export function buildMotLexicon(entries: readonly MotLexiconEntry[]): MotLexicon {
  const models = new Map<string, string[]>()
  const skeletons = new Map<string, string[]>()
  const makes = new Map<string, Set<string>>()
  const makeSkeletons = new Map<string, Set<string>>()
  for (const e of entries) {
    for (const name of e.modelNames) {
      const k = motNameKey(name)
      if (!k) continue
      const list = models.get(k) ?? []
      if (!list.includes(e.key)) list.push(e.key)
      models.set(k, list)
      // "Lacetti" is read "ch" (Лачетті), "Celica" "s": both readings of a soft c are indexed.
      for (const sk of new Set([motSkeleton(k), motSkeleton(k, 'C')])) {
        const skList = skeletons.get(sk) ?? []
        if (!skList.includes(e.key)) skList.push(e.key)
        skeletons.set(sk, skList)
      }
    }
    const make = e.key.split('/')[0] ?? ''
    for (const name of e.makeNames) {
      const k = motNameKey(name)
      if (!k) continue
      const set = makes.get(k) ?? new Set<string>()
      set.add(make)
      makes.set(k, set)
      const sk = motSkeleton(k)
      if (sk.length >= MAKE_SKELETON_MIN) {
        const skSet = makeSkeletons.get(sk) ?? new Set<string>()
        skSet.add(make)
        makeSkeletons.set(sk, skSet)
      }
    }
  }
  return { models, skeletons, makes, makeSkeletons }
}

const MILEAGE =
  /(\d{1,3}(?:[\s,.]\d{3}){1,6}|\d{1,9}(?:[.,]\d{1,3})?)\s{0,3}(тис(?:яч[іиа]?)?|тыс(?:яч[иа]?)?|thousand|k|к)?\.?\s{0,3}(kilomet(?:er|re)s?|kms?|км|miles?|mi|милі|миль|мили|миля)?(?![\p{L}\p{N}])/giu

const MILE_UNITS = /^(?:miles?|mi|милі|миль|мили|миля)$/i

/**
 * Mileage phrase of a query -> km: "200 тис", "200 тыс. км", "150k km", "150 000 км", "120000 miles", "120k mi". A number counts only
 * with a thousands word, a distance unit, or at 10 000 and up, so "2015", "2.0 TDI" and "190 км" are not mileage.
 */
export function parseMileageKm(text: string): { km: number; span: Span } | null {
  for (const m of text.matchAll(MILEAGE)) {
    const [whole, matched = '', thousands, unit] = m
    let num = matched
    let offset = 0
    for (;;) {
      const grouped = /^\d{1,3}(?:[\s,.]\d{3}){1,6}$/.test(num)
      const value = grouped ? Number(num.replace(/[\s,.]/g, '')) : Number(num.replace(',', '.'))
      if (!Number.isFinite(value)) break
      // "150 k" and "150 тис" are thousands; a grouped number ("150 000") already is.
      const scaled = thousands ? value * 1000 : value
      const km = Math.round(unit && MILE_UNITS.test(unit) ? scaled * MILES_TO_KM : scaled)
      const unusable = (!thousands && !unit && value < BARE_MILEAGE_MIN) || km < MIN_KM || km > MAX_KM
      if (!unusable) {
        const start = (m.index ?? 0) + offset
        return { km, span: { start, end: start + whole.length - offset } }
      }
      // A digit of the model name can glue onto the number ("EV6 100k" -> "6 100", "Model 3 120 000 км"): drop the
      // leading digit group (space-separated only) and read the rest.
      const head = grouped ? /^\d{1,3}\s/.exec(num) : null
      if (!head) break
      num = num.slice(head[0].length)
      offset += head[0].length
    }
  }
  return null
}

/**
 * The query without its mileage phrase, for the sources that do not read mileage ("Golf 100 тис гальма" -> "Golf гальма"): the
 * number only pulls the embedding towards "100" models. Only a phrase with a word or unit is cut (never a bare "12345"); the
 * query itself when nothing is left.
 */
export function stripMileage(text: string): string {
  const m = parseMileageKm(text)
  if (!m || !/\p{L}/u.test(text.slice(m.span.start, m.span.end))) return text
  const rest = (text.slice(0, m.span.start) + ' ' + text.slice(m.span.end)).replace(/\s+/g, ' ').trim()
  return rest || text
}

type Word = Span & { key: string }

type Run = Span & { first: number; last: number; keys: readonly string[] }

/** Every whole-word run (longest first at each position) of the query that is a name in `index`; later runs never overlap an earlier one. */
function findRuns(
  words: readonly Word[],
  lookup: (name: string) => { keys: Iterable<string> } | undefined,
  blocked: readonly Span[]
): Run[] {
  const runs: Run[] = []
  for (let i = 0; i < words.length;) {
    let hit: Run | null = null
    for (let width = Math.min(MAX_RUN_WORDS, words.length - i); width >= 1 && !hit; width--) {
      const run = words.slice(i, i + width)
      const start = run[0]!.start
      const end = run[width - 1]!.end
      if (blocked.some(b => start < b.end && end > b.start)) continue
      const found = lookup(run.map(w => w.key).join(''))
      if (found) hit = { start, end, first: i, last: i + width - 1, keys: [...found.keys] }
    }
    if (hit) {
      runs.push(hit)
      i = hit.last + 1
    } else i++
  }
  return runs
}

const EDGE_LEAD = new Set(' ,.;:!?-')
const EDGE_TAIL = new Set(' ,.;:-')

/** Strips leading `, . ; : ! ? -` and trailing `, . ; : -` plus spaces (a linear scan, no regex backtracking). */
function trimPunctuation(s: string): string {
  let a = 0
  let b = s.length
  while (a < b && EDGE_LEAD.has(s[a]!)) a++
  while (b > a && EDGE_TAIL.has(s[b - 1]!)) b--
  return s.slice(a, b)
}

/**
 * Splits a query into model keys, mileage / band and the symptom text. The model is the longest named run (a name of up to
 * {@link SHORT_MODEL_KEY} characters needs its make in the query); when a make is named, only that make's models count, and if none
 * of them is named the model run is read on its own. No model = `models` is empty: that is the miss rule of the `mot` source, since
 * no distance separates a fault question from an off-topic one.
 */
export function resolveMotQuery(text: string, lexicon: MotLexicon): MotQueryParse {
  const mileage = parseMileageKm(text)
  const blocked = mileage ? [mileage.span] : []
  const words: Word[] = [...text.matchAll(WORD)].map(m => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    key: fold(m[0])
  }))
  const makeRuns = findRuns(
    words,
    name => {
      // A Cyrillic make is also matched by sound ("Нісан" = Nissan, the catalog respelling is "Ніссан").
      const keys =
        lexicon.makes.get(name) ?? (HAS_CYRILLIC.test(name) ? lexicon.makeSkeletons.get(motSkeleton(name)) : undefined)
      return keys ? { keys } : undefined
    },
    blocked
  )
  const makeSlugs = new Set(makeRuns.flatMap(r => r.keys))
  const modelRuns = findRuns(
    words,
    name => {
      const keys = lexicon.models.get(name)
      if (keys) return { keys }
      // A Cyrillic name ("Гольф") matches by sound; Latin words stay exact, and a make ("Ауді" ~ "Idea") is never a sound-alike model.
      const alike =
        HAS_CYRILLIC.test(name) && !lexicon.makes.has(name) ? lexicon.skeletons.get(motSkeleton(name)) : undefined
      return alike ? { keys: alike } : undefined
    },
    blocked
  )

  const usable = (run: Run, onlyMakes: boolean): string[] => {
    const nameKey = words
      .slice(run.first, run.last + 1)
      .map(w => w.key)
      .join('')
    const keys = run.keys.filter(k => !onlyMakes || makeSlugs.has(k.split('/')[0] ?? ''))
    return nameKey.length <= SHORT_MODEL_KEY ? keys.filter(k => makeSlugs.has(k.split('/')[0] ?? '')) : keys
  }
  const pick = (onlyMakes: boolean): { run: Run; keys: string[] } | null => {
    let best: { run: Run; keys: string[] } | null = null
    for (const run of modelRuns) {
      const keys = usable(run, onlyMakes)
      if (keys.length === 0) continue
      const better = !best || run.end - run.start > best.run.end - best.run.start
      if (better) best = { run, keys }
    }
    return best
  }
  const chosen = (makeSlugs.size > 0 ? pick(true) : null) ?? pick(false)

  const cut: Span[] = [...blocked]
  if (chosen) {
    cut.push(chosen.run)
    const owners = new Set(chosen.keys.map(k => k.split('/')[0] ?? ''))
    for (const r of makeRuns) if (r.keys.some(s => owners.has(s))) cut.push(r)
  }
  const symptoms = trimPunctuation(
    text
      .split('')
      .map((ch, i) => (cut.some(s => i >= s.start && i < s.end) ? ' ' : ch))
      .join('')
      .replace(/\s+/g, ' ')
  )
  return {
    models: chosen?.keys ?? [],
    km: mileage?.km ?? null,
    band: mileage ? motBandOf('car', mileage.km) : null,
    symptoms
  }
}

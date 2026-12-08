import type { SemanticLang, SemanticSource } from '@carplates/shared'

/**
 * Golden queries of the semantic search (A3d.4): real-looking questions per language with the document a good answer must
 * contain. `pnpm ai:golden` runs them against the dev index and reports hits, false misses, false matches and the distance bands
 * that `SEMANTIC_MISS_DISTANCE_BY_SOURCE` / `SEMANTIC_SOURCE_BONUS` are tuned on. Add a row whenever `app.search_misses` or the
 * admin Vectors tab shows a wrong answer.
 *
 * - `expect`: any hit whose `docId` starts with one of these prefixes in the top `GOLDEN_TOP` counts; `'miss'` = nothing in the
 *   corpus answers it, the search must say "not found".
 * - `known`: a documented failure (does not fail the run, but is listed).
 */
export type GoldenQuery = {
  q: string
  lang: SemanticLang
  expect: readonly string[] | 'miss'
  known?: string
}

/** How many ranked documents a prefix may appear in to count as found (the home page shows a handful of cards). */
export const GOLDEN_TOP = 3

/** Sources by the prefix of an expected doc id. */
export function sourceOfPrefix(prefix: string): SemanticSource {
  if (prefix.startsWith('help/')) return 'help'
  return prefix.startsWith('recall/') ? 'recall' : 'catalog'
}

const SEARCH = ['help/search']
const REGIONS = ['help/plate-regions', 'help/plate-format']
const SOURCES = ['help/data-sources', 'help/about']
const ABOUT = ['help/about']

export const GOLDEN: readonly GoldenQuery[] = [
  // help, en
  { q: 'what does the AA prefix mean', lang: 'en', expect: REGIONS },
  { q: 'how do I check a VIN', lang: 'en', expect: SEARCH },
  { q: 'where is the VIN', lang: 'en', expect: SEARCH },
  { q: 'why is my plate not found', lang: 'en', expect: SEARCH },
  { q: 'where does the data come from', lang: 'en', expect: SOURCES },
  { q: 'how fresh is the data', lang: 'en', expect: ['help/data-sources'] },
  { q: 'which region is a plate from', lang: 'en', expect: REGIONS },
  { q: 'is the app free', lang: 'en', expect: ABOUT },
  // help, ua
  { q: 'що означає префікс АА', lang: 'ua', expect: REGIONS },
  { q: 'як перевірити VIN', lang: 'ua', expect: SEARCH },
  { q: 'чому номер не знайдено', lang: 'ua', expect: SEARCH },
  { q: 'звідки беруться дані', lang: 'ua', expect: SOURCES },
  { q: 'з якого регіону номер', lang: 'ua', expect: REGIONS },
  { q: 'чи безкоштовний застосунок', lang: 'ua', expect: ABOUT },
  // help, ru
  { q: 'что означает префикс АА', lang: 'ru', expect: REGIONS },
  { q: 'как проверить VIN', lang: 'ru', expect: SEARCH },
  { q: 'почему номер не найден', lang: 'ru', expect: SEARCH },
  { q: 'откуда берутся данные', lang: 'ru', expect: SOURCES },
  { q: 'из какого региона номер', lang: 'ru', expect: REGIONS },
  // catalog
  { q: 'Volkswagen Golf', lang: 'en', expect: ['catalog/volkswagen/golf'] },
  { q: 'Toyota Camry', lang: 'en', expect: ['catalog/toyota/camry'] },
  { q: 'Skoda Octavia', lang: 'en', expect: ['catalog/skoda/octavia'] },
  { q: 'Фольксваген Golf', lang: 'ua', expect: ['catalog/volkswagen/golf'] },
  { q: 'Тойота Camry', lang: 'ru', expect: ['catalog/toyota/camry'] },
  // catalog with a typo or a loose spelling (the catalog cutoff must not reject these)
  { q: 'Volkswagen Golff', lang: 'en', expect: ['catalog/volkswagen'] },
  { q: 'Фольксваген Гольф', lang: 'ua', expect: ['catalog/volkswagen'] },
  { q: 'Renault Megane', lang: 'en', expect: ['catalog/renault'] },
  // recall
  { q: 'Volkswagen Golf airbag recall', lang: 'en', expect: ['recall/', 'catalog/volkswagen/golf'] },
  { q: 'brake recall', lang: 'en', expect: ['recall/'] },
  // nothing in the corpus answers these
  { q: 'pizza recipe', lang: 'en', expect: 'miss' },
  { q: 'weather in Paris tomorrow', lang: 'en', expect: 'miss' },
  { q: 'рецепт борщу', lang: 'ua', expect: 'miss' },
  { q: 'рецепт борща', lang: 'ru', expect: 'miss' },
  { q: 'zzzz qqqq', lang: 'en', expect: 'miss' }
]

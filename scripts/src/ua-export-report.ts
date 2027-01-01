/**
 * Registry cross-check of the ua-export.com product list (docs/bus-families-plan.md): for each product, how many current
 * registrations carry its model code, whether `wikiSearchName` resolves them, and the `wiki_image` status. A **local
 * research aid only**: the CSV is gitignored and nothing from the site goes into the DB or the app. Read-only SQL.
 *
 *   pnpm report:ua-export               # every product (first run crawls the uncached pages, ~36 min)
 *   pnpm report:ua-export --limit 5     # the first N product URLs
 *   pnpm report:ua-export --top 60      # longer console list (default 30)
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { createDb } from '@carplates/db'
import { wikiImageKey, wikiSearchName } from '@carplates/shared'
import { stringify } from 'csv-stringify/sync'
import { sql } from 'drizzle-orm'

import { getPage, listProductUrls, loadRobots } from './ua-export-fetch.js'
import { parseProduct, type UaExportProduct } from './ua-export-parse.js'

const CSV_PATH = join(import.meta.dirname, '..', '.data', 'ua-export', 'report.csv')

/** Site category (brand / family) -> registry brands, where they differ from the lower-cased category name. */
const FAMILY_BRANDS: Readonly<Record<string, readonly string[]>> = {
  эталон: ['баз', 'еталон', 'эталон'],
  атаман: ['атаман', 'ataman'],
  'рута next': ['рута'],
  'заз daewoo': ['заз', 'daewoo'],
  тата: ['tata', 'тата'],
  мудан: ['mudan', 'мудан'],
  volat: ['volat', 'мзкт'],
  камаз: ['камаз', 'kamaz'],
  краз: ['краз', 'kraz'],
  маз: ['маз', 'maz'],
  'foton & daimler кобальт': ['foton'],
  'new holand': ['new holland'],
  caterpiller: ['caterpillar']
}

// Cyrillic letters that look like Latin ones (as in shared `upfitters.ts`), so `А079` and `A079` compare equal.
const LOOKALIKE: Readonly<Record<string, string>> = {
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  Х: 'X'
}

export const foldCode = (text: string): string =>
  text
    .toUpperCase()
    .replace(/[А-Я]/g, ch => LOOKALIKE[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim()

/** The site's brand / family category: the second breadcrumb level, or the only one. */
export const productFamily = (categories: readonly string[]): string => categories[1] ?? categories[0] ?? ''

export function registryBrands(family: string): readonly string[] {
  const key = family.toLowerCase()
  return FAMILY_BRANDS[key] ?? (key ? [key] : [])
}

/** The folded model code in a product title: no "(пригород)" note, no brand word or "МАЗ-" prefix, the first run that has a digit. */
export function productCode(title: string, brands: readonly string[]): string {
  const brandWords = new Set(brands.map(foldCode))
  const words = foldCode(title.replace(/\([^)]*\)/g, ' '))
    .split(' ')
    .filter(w => !brandWords.has(w))
    .map(w => {
      const dash = w.indexOf('-')
      return brandWords.has(w.slice(0, dash)) ? w.slice(dash + 1) : w
    })
  const at = words.findIndex(w => /\d/.test(w))
  if (at === -1) return words.join(' ')
  // "А 079.14": a lone letter or two before the number belongs to the code.
  const prefix = words[at - 1]
  return prefix && /^[A-ZА-ЯІ]{1,2}$/.test(prefix) ? `${prefix} ${words[at]}` : (words[at] ?? '')
}

/**
 * Matches the code inside folded registry text whatever the separators (`A-079.14`, `A07914`); a following digit means
 * another model, a following letter is a variant. A code that starts with a digit may follow a letter (`A079.45`).
 */
export function codePattern(code: string): RegExp | null {
  const runs = code.match(/\d+|[A-ZА-ЯІ]+/g)
  if (!runs) return null
  const before = /^\d/.test(code) ? '(?<!\\d)' : '(?<![A-ZА-ЯІ0-9])'
  const after = /\d$/.test(code) ? '(?!\\d)' : '(?![A-ZА-ЯІ])'
  return new RegExp(`${before}${runs.join('[\\s.\\-/]*')}${after}`)
}

type Pair = { brand: string; model: string; n: number }
type Product = UaExportProduct & { url: string }

export type ReportRow = {
  family: string
  title: string
  code: string
  cars: number
  carsWithPhoto: number
  pairs: number
  topBrand: string
  topModel: string
  alias: string
  topStatus: string
  statuses: string
  specs: number
  url: string
}

/** `pairs` = registry brand/model counts; `statuses` = `wiki_image` year-0 status by `brand\0model` key. */
export function reportRow(product: Product, pairs: readonly Pair[], statuses: ReadonlyMap<string, string>): ReportRow {
  const family = productFamily(product.categories)
  const brands = registryBrands(family)
  const code = productCode(product.title, brands)
  const pattern = codePattern(code)
  const matched = pattern
    ? pairs
        .filter(p => {
          const brand = brands.find(b => p.brand === b || p.brand.startsWith(`${b} `) || p.brand.startsWith(`${b}-`))
          // The model may sit in the brand text, so both are searched.
          return brand !== undefined && pattern.test(foldCode(`${p.brand.slice(brand.length)} ${p.model}`))
        })
        .sort((a, b) => b.n - a.n)
    : []
  const statusOf = (p: Pair): string => {
    const key = wikiImageKey(p.brand, p.model)
    return statuses.get(`${key.brand}\u0000${key.model}`) ?? 'none'
  }
  const byStatus = new Map<string, number>()
  for (const p of matched) byStatus.set(statusOf(p), (byStatus.get(statusOf(p)) ?? 0) + p.n)
  const top = matched[0]
  const alias = wikiSearchName(top?.brand ?? brands[0] ?? '', top?.model || code)
  return {
    family,
    title: product.title,
    code,
    cars: matched.reduce((sum, p) => sum + p.n, 0),
    carsWithPhoto: byStatus.get('ok') ?? 0,
    pairs: matched.length,
    topBrand: top?.brand ?? '',
    topModel: top?.model ?? '',
    alias: alias ? `${alias.brand} ${alias.model}` : '',
    topStatus: top ? statusOf(top) : '',
    statuses: [...byStatus].map(([status, n]) => `${status}:${n}`).join(' '),
    specs: product.specs.length,
    url: product.url
  }
}

async function loadProducts(limit: number | undefined): Promise<Product[]> {
  const rules = await loadRobots(false)
  const all = await listProductUrls(rules, false)
  const urls = limit ? all.slice(0, limit) : all
  const products: Product[] = []
  for (const [i, url] of urls.entries()) {
    const html = await getPage(url, rules, false)
    const product = html ? parseProduct(html) : null
    if (product) products.push({ ...product, url })
    if ((i + 1) % 25 === 0) console.log(`  pages ${i + 1}/${urls.length}`)
  }
  console.log(`${products.length} products from ${urls.length} URLs`)
  return products
}

async function loadRegistry(brands: readonly string[]): Promise<{ pairs: Pair[]; statuses: Map<string, string> }> {
  const pattern = `^(${brands.map(b => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([ -]|$)`
  const { db, close } = createDb()
  try {
    const { rows: pairs } = await db.execute<Pair>(sql`
      SELECT lower(btrim(brand)) AS brand, lower(btrim(coalesce(model, ''))) AS model, count(*)::int AS n
      FROM registry.current_registration
      WHERE btrim(brand) ~* ${pattern}
      GROUP BY 1, 2`)
    const { rows } = await db.execute<{ brand: string; model: string; status: string }>(sql`
      SELECT brand, model, status FROM registry.wiki_image WHERE year = 0 AND brand ~* ${pattern}`)
    return { pairs, statuses: new Map(rows.map(r => [`${r.brand}\u0000${r.model}`, r.status])) }
  } finally {
    await close()
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter(a => a !== '--'),
    options: { limit: { type: 'string' }, top: { type: 'string' } }
  })
  const products = await loadProducts(Number(values.limit) || undefined)
  const brands = [...new Set(products.flatMap(p => registryBrands(productFamily(p.categories))))]
  if (!brands.length) return
  console.log(`reading the registry for ${brands.length} brands`)
  const { pairs, statuses } = await loadRegistry(brands)

  const rows = products
    .map(p => reportRow(p, pairs, statuses))
    .sort((a, b) => b.cars - b.carsWithPhoto - (a.cars - a.carsWithPhoto) || b.cars - a.cars)
  await mkdir(join(CSV_PATH, '..'), { recursive: true })
  // The BOM makes Excel read the Cyrillic as UTF-8.
  await writeFile(CSV_PATH, stringify(rows, { header: true, bom: true }))

  const top = Number(values.top) || 30
  const seen = new Set<string>()
  console.log(`\ntop ${top} codes by cars without a wiki photo:`)
  for (const r of rows) {
    const key = `${r.family}\u0000${r.code}`
    if (!r.cars || seen.has(key)) continue
    seen.add(key)
    console.log(
      `  ${r.family.padEnd(14)} ${r.code.padEnd(14)} cars ${String(r.cars).padStart(7)}  photo ${String(r.carsWithPhoto).padStart(7)}  ${r.alias || '-'}  [${r.statuses}]`
    )
    if (seen.size >= top) break
  }
  console.log(`\n${rows.filter(r => r.cars).length}/${rows.length} products found in the registry -> ${CSV_PATH}`)
}

if (process.argv[1] === import.meta.filename) await main()

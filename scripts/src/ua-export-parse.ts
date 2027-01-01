/**
 * Pure parser for one ua-export.com product page (docs/bus-families-plan.md). A **local research aid only**: the
 * result feeds a gitignored report and is never stored in the DB, shown in the app or re-hosted.
 */
import { load } from 'cheerio'
import { z } from 'zod'

const text = z.string().min(1)

export const uaExportSpecSchema = z.object({
  /** The table's sub-heading ("ДВИГАТЕЛЬ"), or `null` for a table without one. */
  section: text.nullable(),
  name: text,
  /** One per value column; a few pages compare two variants side by side. */
  values: z.array(z.string()).min(1)
})

export const uaExportProductSchema = z.object({
  title: text,
  /** Breadcrumb categories, outermost first: `['Автобусы', 'Эталон']` (vehicle type, then brand / family). */
  categories: z.array(text),
  specs: z.array(uaExportSpecSchema)
})

export type UaExportSpec = z.infer<typeof uaExportSpecSchema>
export type UaExportProduct = z.infer<typeof uaExportProductSchema>

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** The product on the page, or `null` when the page has no product title (not a product page). */
export function parseProduct(html: string): UaExportProduct | null {
  const $ = load(html)
  const title = clean($('h1.product_title').first().text())
  if (!title) return null

  const categories = $('.woocommerce-breadcrumb a[href*="/product-category/"]')
    .map((_, a) => clean($(a).text()))
    .get()
    .filter(Boolean)

  $('#tab-description br').replaceWith(' ')

  // Some pages repeat the whole table, so rows are deduped.
  const specs = new Map<string, UaExportSpec>()
  $('#tab-description table').each((_, table) => {
    let section: string | null = null
    $(table)
      .find('tr')
      // Only this table's own rows; a layout row that wraps another table is not a spec row.
      .filter((_, tr) => $(tr).closest('table').is(table) && !$(tr).find('table').length)
      .each((_, tr) => {
        const cells = $(tr)
          .children('td, th')
          .map((_, td) => clean($(td).text()))
          .get()
        if (cells.length === 1) {
          section = cells[0] || section
          return
        }
        // "№ п/п" tables carry a numbering column, a header row and a "1 2 3" column-number row.
        if (cells[0]?.startsWith('№')) return
        if (cells.length > 2 && /^\d*\.?$/.test(cells[0] ?? '')) cells.shift()
        const [first = '', ...values] = cells
        const name = first.replace(/:$/, '')
        if (!name || /^\d+$/.test(name) || !values.some(Boolean)) return
        const spec = { section, name, values }
        specs.set(JSON.stringify(spec), spec)
      })
  })

  return uaExportProductSchema.parse({ title, categories, specs: [...specs.values()] })
}

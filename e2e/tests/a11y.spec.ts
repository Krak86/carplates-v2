import { denormalizePlate } from '@carplates/shared'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

import { signIn } from '../fixtures/auth.ts'
import { expect, test } from '../fixtures/test.ts'
import { SEED_PLATE, SEED_VIN } from '../fixtures/seed.ts'

/**
 * Browser axe over the pages of docs/accessibility-plan.md section 3, light and dark, desktop (1280) and mobile (360x800).
 * Every run prints one line per page and theme with the node count per rule, so the section 3 table is re-measured by `pnpm e2e`.
 * Gate: any rule (all impacts) that is not in the page's KNOWN allow-list fails. KNOWN shrinks as plan steps land:
 * `color-contrast` went with Step 10 and `target-size` with Step 9 (the seeded pages are clean), so every list is empty today. Counts at 360px depend on load timing, so they are printed, not asserted.
 */
type Spec = { name: string; path: string; signedIn?: boolean; ready?: (page: Page) => Promise<void> }

const PAGES: Array<Spec & { known: string[] }> = [
  { name: 'home', path: '/', known: [] },
  { name: 'plate', path: `/${denormalizePlate(SEED_PLATE)}`, known: [] },
  { name: 'vin', path: `/${SEED_VIN}`, known: [] },
  { name: 'read-plates', path: '/read/plates', known: [] },
  { name: 'stats', path: '/stats', known: [] },
  { name: 'alarms', path: '/alarms', known: [] },
  { name: 'compare', path: '/compare', known: [] },
  { name: 'advanced-search', path: '/advanced-search', known: [] },
  { name: 'customs', path: '/customs', known: [] },
  { name: 'login', path: '/login', known: [] },
  { name: 'about', path: '/about', known: [] },
  { name: 'install', path: '/install', known: [] },
  { name: 'privacy', path: '/privacy', known: [] },
  { name: 'terms', path: '/terms', known: [] },
  { name: 'contact', path: '/contact', known: [] },
  { name: 'history', path: '/history', known: [] },
  { name: 'favorites', path: '/favorites', known: [] },
  { name: 'features', path: '/features', known: [] },
  { name: 'sitemap', path: '/sitemap', known: [] },
  { name: 'releases', path: '/releases', known: [] },
  { name: 'alternatives', path: '/alternatives', known: [] },
  { name: 'data-status', path: '/data-status', known: [] },
  { name: 'showroom', path: '/showroom', known: [] },
  { name: 'play', path: '/play', known: [] },
  { name: 'relax', path: '/relax', known: [] },
  { name: 'read', path: '/read', known: [] },
  { name: 'read-body-types', path: '/read/body-types', known: [] },
  { name: 'read-sizes', path: '/read/sizes', known: [] },
  { name: 'read-fleet', path: '/read/fleet', known: [] },
  { name: 'read-generations', path: '/read/generations', known: [] },
  { name: 'read-electric', path: '/read/electric', known: [] },
  { name: 'read-imports', path: '/read/imports', known: [] },
  { name: 'read-safety', path: '/read/safety', known: [] },
  { name: 'read-fuel', path: '/read/fuel', known: [] },
  { name: 'read-vin', path: '/read/vin', known: [] },
  { name: 'read-extremes', path: '/read/extremes', known: [] },
  { name: 'read-recalls', path: '/read/recalls', known: [] },
  { name: 'read-auctions', path: '/read/auctions', known: [] },
  { name: 'cars', path: '/cars', known: [] },
  { name: 'cars-make', path: '/cars/toyota', known: [] },
  { name: 'cars-model', path: '/cars/toyota/camry', known: [] },
  { name: 'news', path: '/news', known: [] },
  { name: 'auctions', path: '/auctions', known: [] },
  { name: 'fuel', path: '/fuel', known: [] },
  { name: 'safety', path: '/safety', known: [] },
  { name: 'wanted', path: '/wanted', known: [] },
  { name: 'road-safety', path: '/road-safety', known: [] },
  { name: 'discuss', path: '/discuss', known: [] },
  { name: 'settings', path: '/settings', signedIn: true, known: [] },
  { name: 'profile', path: '/profile', signedIn: true, known: [] }
]

const MOBILE = { width: 360, height: 800 }
const THEME_SETTLE_MS = 1200 // colour transitions: measuring earlier shows phantom contrast failures
const LOAD_SETTLE_MS = 2000

/** `/alarms` depends on a live upstream that answers 503 when stale: serve fixed, valid answers instead. */
async function mockAlarms(page: Page): Promise<void> {
  const json = (body: unknown): { status: number; contentType: string; body: string } => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body)
  })
  const now = new Date().toISOString()
  await page.route('**/api/alarms/history**', route =>
    route.fulfill(
      json({
        year: 2025,
        years: [2025],
        sources: [
          {
            source: 'official',
            firstDay: '2025-01-01',
            lastDay: '2025-12-31',
            regions: [
              { region: 'Київська область', alerts: 12, seconds: 36000, longestSeconds: 9000, estimatedAlerts: 0 }
            ]
          }
        ]
      })
    )
  )
  await page.route('**/api/alarms/stats**', route =>
    route.fulfill(
      json({
        day: now.slice(0, 10),
        recordingSince: null,
        total: 0,
        previousTotal: null,
        longest: null,
        shortest: null,
        byHour: Array.from({ length: 24 }, () => 0),
        byRegion: []
      })
    )
  )
  await page.route(/\/api\/alarms(\?.*)?$/, route =>
    route.fulfill(
      json({
        fetchedAt: now,
        regions: [
          {
            region: 'Київська область',
            scope: 'partial',
            types: ['AIR'],
            level: 'Red',
            updatedAt: now,
            areas: [{ name: 'Бучанський район', kind: 'District', types: ['AIR'], level: 'Red', since: now }]
          }
        ]
      })
    )
  )
}

type Counts = Record<string, number>

async function measure(page: Page): Promise<{ counts: Counts; targets: Record<string, string> }> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const counts: Counts = {}
  const targets: Record<string, string> = {}
  for (const v of violations) {
    counts[v.id] = (counts[v.id] ?? 0) + v.nodes.length
    targets[v.id] = v.nodes.map(n => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(' | ')
  }
  return { counts, targets }
}

const format = (counts: Counts): string =>
  Object.entries(counts)
    .map(([id, n]) => `${id}=${n}`)
    .join(' ') || '-'

for (const spec of PAGES) {
  test(`axe: ${spec.name}`, async ({ page, context, baseURL }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    if (mobile) await page.setViewportSize(MOBILE)
    if (spec.signedIn) await signIn(context, baseURL as string)
    if (spec.name === 'alarms') await mockAlarms(page)

    await page.goto(spec.path)
    await expect(page.locator('main#main')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await page.waitForTimeout(LOAD_SETTLE_MS)
    if (spec.signedIn) expect(new URL(page.url()).pathname).toBe(spec.path) // a signed-out redirect would measure the home page

    const width = mobile ? '360' : '1280'
    const unexpected: string[] = []
    const lines: string[] = []
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate(t => {
        document.documentElement.dataset.theme = t
      }, theme)
      await page.waitForTimeout(THEME_SETTLE_MS)
      const { counts, targets } = await measure(page)
      lines.push(`a11y ${width} ${spec.name} ${theme}: ${format(counts)}`)
      for (const id of Object.keys(counts))
        if (!spec.known.includes(id)) unexpected.push(`${theme}: ${id} (${counts[id]}) ${targets[id]}`)
    }
    process.stdout.write(`${lines.join('\n')}\n`)
    testInfo.annotations.push({ type: 'axe', description: lines.join('\n') })
    expect(unexpected, `axe rules outside the allow-list for ${spec.name}`).toEqual([])
  })
}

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
 * `color-contrast` goes with Step 10, `target-size` with Step 9. Counts at 360px depend on load timing, so they are printed, not asserted.
 */
type Spec = { name: string; path: string; signedIn?: boolean; ready?: (page: Page) => Promise<void> }

const CONTRAST = 'color-contrast'
const TARGET = 'target-size'

const PAGES: Array<Spec & { known: string[] }> = [
  { name: 'home', path: '/', known: [CONTRAST] },
  { name: 'plate', path: `/${denormalizePlate(SEED_PLATE)}`, known: [CONTRAST, TARGET] },
  { name: 'vin', path: `/${SEED_VIN}`, known: [CONTRAST, TARGET] },
  { name: 'read-plates', path: '/read/plates', known: [CONTRAST, TARGET] },
  { name: 'stats', path: '/stats', known: [CONTRAST] },
  { name: 'alarms', path: '/alarms', known: [CONTRAST] },
  { name: 'compare', path: '/compare', known: [CONTRAST] },
  { name: 'advanced-search', path: '/advanced-search', known: [CONTRAST] },
  { name: 'customs', path: '/customs', known: [CONTRAST] },
  { name: 'login', path: '/login', known: [CONTRAST] },
  { name: 'settings', path: '/settings', signedIn: true, known: [CONTRAST] },
  { name: 'profile', path: '/profile', signedIn: true, known: [CONTRAST] }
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

import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

import { signIn } from '../fixtures/auth.ts'
import { expect, test } from '../fixtures/test.ts'

/**
 * Wider axe coverage than a11y.spec.ts (docs/accessibility-plan.md Step 10 / (c)): every accent colour on a few pages, and
 * the main popovers / modals while open (axe on the page then covers the open layer). Any violation fails; desktop only
 * (the accent tokens do not depend on width, and the 360px menus are the drawer, covered by reflow.spec.ts).
 */
const ACCENTS = ['green', 'orange', 'red', 'violet', 'neutral'] as const
const ACCENT_PAGES = ['/', '/read/plates', '/stats', '/compare']
const SETTLE_MS = 1200

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

async function violations(page: Page, skip: string[] = []): Promise<string[]> {
  const { violations: found } = await new AxeBuilder({ page }).withTags(TAGS).disableRules(skip).analyze()
  return found.map(v => `${v.id} (${v.nodes.length}) ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`.slice(0, 600))
}

async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.evaluate(t => {
    document.documentElement.dataset.theme = t
  }, theme)
  await page.waitForTimeout(SETTLE_MS)
}

for (const accent of ACCENTS) {
  test(`axe accent ${accent}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop only')
    test.setTimeout(180_000)
    await page.addInitScript(a => localStorage.setItem('carplates.accent', a), accent)
    const found: string[] = []
    for (const path of ACCENT_PAGES) {
      await page.goto(path)
      await expect(page.locator('main#main')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => undefined)
      await page.waitForTimeout(2000)
      expect(await page.evaluate(() => document.documentElement.dataset.accent)).toBe(accent)
      for (const theme of ['light', 'dark'] as const) {
        await setTheme(page, theme)
        for (const v of await violations(page)) found.push(`${path} ${theme}: ${v}`)
      }
    }
    expect(found, `accent ${accent}`).toEqual([])
  })
}

/** `skip`: the hover/tap InfoPopover is a transient `role=tooltip` portalled to <body>, so `region` (content outside a landmark) is expected while it is open. */
const OVERLAYS: Array<{ name: string; path: string; open: (page: Page) => Promise<void>; skip?: string[] }> = [
  {
    name: 'background layers',
    path: '/',
    open: p => p.getByRole('button', { name: 'Background layers' }).click(),
    // The dropdown overlays the "?" of the card beneath it; axe counts the covered part off its target size.
    skip: ['target-size']
  },
  { name: 'whats new', path: '/', open: p => p.getByRole('button', { name: /what.s new/i }).click() },
  { name: 'account menu', path: '/', open: p => p.getByRole('button', { name: 'Account' }).click() },
  { name: 'site menu', path: '/', open: p => p.getByRole('button', { name: 'Site menu' }).click() },
  {
    name: 'info popover',
    path: '/',
    open: p =>
      p
        .getByRole('button', { name: /^What is/ })
        .first()
        .click(),
    skip: ['region']
  },
  { name: 'qr code', path: '/', open: p => p.getByRole('button', { name: 'Show QR code' }).click() },
  { name: 'advanced search', path: '/', open: p => p.getByRole('button', { name: 'Advanced search' }).click() }
]

for (const overlay of OVERLAYS) {
  test(`axe open: ${overlay.name}`, async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile, 'desktop only')
    await signIn(context, baseURL as string)
    await page.goto(overlay.path)
    await expect(page.locator('main#main')).toBeVisible()
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await page.waitForTimeout(2000)
    await overlay.open(page)
    await page.waitForTimeout(600)
    const found: string[] = []
    for (const theme of ['light', 'dark'] as const) {
      await setTheme(page, theme)
      for (const v of await violations(page, overlay.skip)) found.push(`${theme}: ${v}`)
    }
    expect(found, `open ${overlay.name}`).toEqual([])
  })
}

import { denormalizePlate } from '@carplates/shared'

import { signIn } from '../fixtures/auth.ts'
import { expect, test } from '../fixtures/test.ts'
import { SEED_PLATE, SEED_VIN } from '../fixtures/seed.ts'

/**
 * WCAG 1.4.10 reflow (320 CSS px = 400% zoom of 1280) and 1.4.12 text spacing: no horizontal page scroll on the seeded pages,
 * also with the spec's line-height 1.5 / letter 0.12em / word 0.16em / paragraph 2em overrides. Clipped text inside a card is
 * not measurable here (decorative glow layers also overflow): that part was checked by hand, see docs/accessibility-plan.md Step 9.
 */
const PAGES: Array<{ name: string; path: string; signedIn?: boolean }> = [
  { name: 'home', path: '/' },
  { name: 'plate', path: `/${denormalizePlate(SEED_PLATE)}` },
  { name: 'vin', path: `/${SEED_VIN}` },
  { name: 'read-plates', path: '/read/plates' },
  { name: 'stats', path: '/stats' },
  { name: 'compare', path: '/compare' },
  { name: 'advanced-search', path: '/advanced-search' },
  { name: 'customs', path: '/customs' },
  { name: 'login', path: '/login' },
  { name: 'settings', path: '/settings', signedIn: true },
  { name: 'profile', path: '/profile', signedIn: true }
]

const SPACING =
  '*{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important}p{margin-bottom:2em !important}'

for (const spec of PAGES) {
  test(`reflow 320px + text spacing: ${spec.name}`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    if (spec.signedIn) await signIn(context, baseURL as string)
    await page.goto(spec.path)
    await expect(page.locator('main#main')).toBeVisible()
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await page.waitForTimeout(1500)
    const overflow = (): Promise<number> =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    // Names the widest offenders so a CI-only overflow is diagnosable from the log.
    const offenders = (): Promise<string[]> =>
      page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        // Fixed layers (backgrounds, banners) only grow with the page, so they hide the real culprit: list the widest static ones first.
        const isFixed = (el: Element): boolean => {
          for (let e: Element | null = el; e; e = e.parentElement)
            if (getComputedStyle(e).position === 'fixed') return true
          return false
        }
        const label = (el: Element, why: string): string =>
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} ${why} "${(el.textContent ?? '').trim().slice(0, 30)}"`
        const all = Array.from(document.body.querySelectorAll('*')).filter(el => !isFixed(el))
        // 1) boxes past the edge; 2) boxes whose own content (long word, wide text) overflows them: element rects do not show that.
        const boxes = all
          .filter(el => el.getBoundingClientRect().right > limit + 0.5)
          .sort((x, y) => y.getBoundingClientRect().right - x.getBoundingClientRect().right)
          .slice(0, 4)
          .map(el => label(el, `box-right=${Math.round(el.getBoundingClientRect().right)}`))
        const content = all
          .filter(
            el =>
              el.scrollWidth > el.clientWidth + 0.5 &&
              el.clientWidth > 0 &&
              getComputedStyle(el).overflowX === 'visible'
          )
          .slice(0, 4)
          .map(el => label(el, `scrollWidth=${el.scrollWidth} clientWidth=${el.clientWidth}`))
        const text: string[] = []
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        for (let n = walker.nextNode(); n && text.length < 4; n = walker.nextNode()) {
          if (!n.parentElement || isFixed(n.parentElement)) continue
          const range = document.createRange()
          range.selectNodeContents(n)
          const right = range.getBoundingClientRect().right
          if (right > limit + 0.5)
            text.push(
              `text-right=${Math.round(right)} "${(n.textContent ?? '').trim().slice(0, 30)}" in ${n.parentElement.tagName.toLowerCase()}.${String(n.parentElement.className).slice(0, 60)}`
            )
        }
        return [...boxes, ...content, ...text]
      })
    expect(await overflow(), `horizontal scroll at 320px: ${(await offenders()).join(' | ')}`).toBeLessThanOrEqual(0)
    await page.addStyleTag({ content: SPACING })
    await page.waitForTimeout(300)
    expect(await overflow(), 'horizontal scroll with text spacing').toBeLessThanOrEqual(0)
  })
}

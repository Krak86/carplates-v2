import { denormalizePlate } from '@carplates/shared'
import AxeBuilder from '@axe-core/playwright'

import { expect, test } from '../fixtures/test.ts'
import { SEED_PLATE } from '../fixtures/seed.ts'

// Gate on serious/critical only. BASELINE_GAPS are known failures owned by docs/accessibility-plan.md (step 9, hit areas / accessible
// names); remove an id here when its plan step lands so it can't regress. Anything else new fails the build.
const BASELINE_GAPS = ['target-size', 'label-content-name-mismatch']
async function seriousViolations(page: import('@playwright/test').Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .disableRules(BASELINE_GAPS)
    .analyze()
  return violations
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${v.id} (${v.impact}): ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)
}

test('home has no serious/critical axe issues', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: /plate|VIN/i })).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])
})

test('result page has no serious/critical axe issues', async ({ page }) => {
  await page.goto(`/${denormalizePlate(SEED_PLATE)}`)
  await expect(page.getByText('CAMRY').first()).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])
})

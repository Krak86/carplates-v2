import { expect, test } from '../fixtures/test.ts'
import { denormalizePlate } from '@carplates/shared'
import { SEED_BRAND, SEED_PLATE, SEED_VIN } from '../fixtures/seed.ts'

test.describe('search', () => {
  test('plate search renders the result card and the lazy sections load', async ({ page, problems }) => {
    await page.goto('/')
    await page.getByRole('textbox', { name: /plate|VIN/i }).fill(SEED_PLATE)
    await page.getByRole('button', { name: 'Search', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/${denormalizePlate(SEED_PLATE)}`))
    await expect(page.getByText(SEED_BRAND, { exact: false }).first()).toBeVisible()
    await expect(page.getByText('CAMRY').first()).toBeVisible()

    // LazySection mounts near the viewport: scroll down and each section header replaces its collapsed placeholder.
    const lazyHeaders = ['Show history', 'Show size']
    await expect(async () => {
      await page.mouse.wheel(0, 3000)
      for (const name of lazyHeaders)
        await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible({ timeout: 500 })
    }).toPass({ timeout: 20_000 })
    expect(await problems.cspViolations()).toEqual([])
    expect(problems.pageErrors).toEqual([])
  })

  test('VIN search renders a result', async ({ page, problems }) => {
    await page.goto('/')
    await page.getByRole('textbox', { name: /plate|VIN/i }).fill(SEED_VIN)
    await page.getByRole('button', { name: 'Search', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/${SEED_VIN}`))
    await expect(page.getByText(SEED_VIN).first()).toBeVisible()
    expect(await problems.cspViolations()).toEqual([])
    expect(problems.pageErrors).toEqual([])
  })
})

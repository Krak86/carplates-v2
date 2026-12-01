import { expect, test } from '../fixtures/test.ts'

// The choice is stored under `carplates.theme` (ui-store.ts) and applied to <html data-theme> before first paint.
test('dark theme toggle persists after reload', async ({ page, problems }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.getByRole('button', { name: 'menu' }).click()
  const group = page.getByRole('group', { name: 'Theme' })
  await group.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'menu' }).click()
  await expect(group.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true')

  expect(await problems.cspViolations()).toEqual([])
  expect(problems.pageErrors).toEqual([])
})

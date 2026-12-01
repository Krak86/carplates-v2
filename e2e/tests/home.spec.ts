import { test, expect } from '../fixtures/test.ts'

test('home returns 200 and renders', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  await expect(page.locator('#root')).not.toBeEmpty()
})

// Guards the jitless Zod config and the chunk layout: under the production CSP (no 'unsafe-eval') the app must boot silently.
test('home loads with no console errors and no CSP violations', async ({ page, problems }) => {
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('textbox', { name: /plate|VIN/i })).toBeVisible()
  await page.waitForLoadState('networkidle')

  expect(await problems.cspViolations()).toEqual([])
  expect(problems.pageErrors).toEqual([])
  expect(problems.consoleErrors).toEqual([])
})

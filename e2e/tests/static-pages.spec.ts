import { expect, test } from '../fixtures/test.ts'

// One page per type: an about/legal-style page, a data page, a catalog-style page. Each must render and stay indexable.
for (const path of ['/about', '/stats', '/showroom']) {
  test(`${path} renders and is not noindex`, async ({ page, request, problems }) => {
    const html = await (await request.get(path)).text()
    expect(html).not.toMatch(/<meta name="robots" content="[^"]*noindex/i)

    const response = await page.goto(path)
    expect(response?.status()).toBe(200)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0)

    expect(await problems.cspViolations()).toEqual([])
    expect(problems.pageErrors).toEqual([])
  })
}

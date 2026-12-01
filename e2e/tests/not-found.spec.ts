import { expect, test } from '../fixtures/test.ts'

// Unknown paths fall through to the SPA catch-all: a 200 shell that must not be indexed under the home page's tags (spa.controller.ts).
test('unknown route renders the app shell and is noindex', async ({ page, request, problems }) => {
  const path = '/no/such/page'
  const html = await (await request.get(path)).text()
  expect(html).toMatch(/<meta name="robots" content="[^"]*noindex/i)

  await page.goto(path)
  await expect(page.getByRole('textbox', { name: /plate|VIN/i })).toBeVisible()
  expect(await problems.cspViolations()).toEqual([])
  expect(problems.pageErrors).toEqual([])
})

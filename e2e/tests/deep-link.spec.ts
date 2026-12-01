import { denormalizePlate } from '@carplates/shared'

import { expect, test } from '../fixtures/test.ts'
import { SEED_PLATE } from '../fixtures/seed.ts'

// The api serves the SPA catch-all with per-plate tags injected into the HTML, before any JS runs (link unfurlers read these).
test('deep link /<plate> has a server-rendered title and og: meta', async ({ request }) => {
  const plate = denormalizePlate(SEED_PLATE)
  const response = await request.get(`/${plate}`)
  expect(response.status()).toBe(200)
  const html = await response.text()

  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]
  expect(title).toBeTruthy()
  expect(title).toContain(SEED_PLATE)
  expect(title).toContain('TOYOTA CAMRY')
  expect(title).not.toBe(/<title>([^<]*)<\/title>/.exec(await (await request.get('/')).text())?.[1])

  for (const prop of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type']) {
    expect(html, prop).toMatch(new RegExp(`<meta property="${prop}" content="[^"]+"`))
  }
  expect(html).toContain(`<meta property="og:title" content="${title}">`)
})

// Mirrors the deploy smoke in `infra/vps/deploy-api.sh` (which cannot use a pinned plate: prod has real data): a plate that is not
// in the registry must still be a 404 from the API and a 200 SPA page with og:title. Keep the two in sync.
test('unknown plate: API 404, SPA page still 200 with og:title (deploy smoke contract)', async ({ request }) => {
  const api = await request.get('/api/plate/AA0000AA')
  expect(api.status()).toBe(404)

  const page = await request.get('/AA0000AA')
  expect(page.status()).toBe(200)
  expect(await page.text()).toContain('og:title')
})

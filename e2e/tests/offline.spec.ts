import { denormalizePlate } from '@carplates/shared'

import { expect, test } from '../fixtures/test.ts'
import { SEED_PLATE } from '../fixtures/seed.ts'

// The service worker only exists in the production build (which is what e2e serves). Lookups persist to IndexedDB (`lib/offline-cache.ts`).
test('service worker registers and a looked-up plate still shows offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  // clientsClaim: the page is controlled without a reload once the worker activates.
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await page.getByRole('textbox', { name: /plate|VIN/i }).fill(SEED_PLATE)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/${denormalizePlate(SEED_PLATE)}`))
  await expect(page.getByText('CAMRY').first()).toBeVisible()
  // Let the persister flush to IndexedDB before the network goes away.
  await page.waitForTimeout(1500)

  // The fixture's CSP route would try the (now dead) network for documents; the worker answers them from here on.
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.setOffline(true)
  await page.reload()

  await expect(page.getByText('CAMRY').first()).toBeVisible()
  await expect(page.getByText('TOYOTA').first()).toBeVisible()
})

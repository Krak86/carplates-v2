import { expect, test as base } from '@playwright/test'

// Nothing here may reach production: PHP requests are answered by the mu-plugin stub, the browser is cut off from every
// other host, and window.open only records its arguments.
const test = base.extend({
  noProduction: [
    async ({ baseURL, context, request }, use) => {
      const response = await request.get('/carsua-check/')
      expect(response.headers()['x-carsua-stub'], 'the carsua API stub is not mounted').toBe('1')

      const blocked = []
      await context.route(
        url => url.origin !== baseURL && url.protocol.startsWith('http'),
        route => {
          blocked.push(route.request().url())
          return route.abort()
        }
      )
      await context.addInitScript(() => {
        window.carsuaOpened = []
        window.open = (...args) => {
          window.carsuaOpened.push(args)
          return null
        }
      })

      await use()

      expect(blocked.filter(url => new URL(url).hostname.endsWith('carsua.app'))).toEqual([])
    },
    { auto: true }
  ]
})

const QUERY = '  AA 1234/BB  '
const OPENED = [['https://carsua.app/AA%201234%2FBB?lang=en&ref=wp-127.0.0.1', '_blank', 'noopener']]

async function submitCheck(page, form) {
  await form.getByRole('textbox').fill(QUERY)
  await form.getByRole('button', { name: 'Check' }).click()
  await expect.poll(() => page.evaluate(() => window.carsuaOpened)).toEqual(OPENED)
}

async function insertBlock(page, title) {
  const toggle = page.getByRole('button', { name: 'Block Inserter', exact: true })
  await toggle.click()
  await page.getByRole('searchbox', { name: 'Search' }).fill(title)
  // Not exact: the accessible name starts with the block's dashicon glyph.
  await page.getByRole('option', { name: title }).click()
  await toggle.click()
}

test('both blocks are inserted in the editor, published, and the check form opens carsua.app', async ({ page }) => {
  await page.goto('/wp-admin/post-new.php?post_type=page')
  // The welcome guide and the starter pattern dialog cover the editor on a fresh site.
  await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId())
  await page.evaluate(() => {
    const preferences = window.wp.data.dispatch('core/preferences')
    preferences.set('core/edit-post', 'welcomeGuide', false)
    preferences.set('core', 'enableChoosePatternModal', false)
  })

  const canvas = page.frameLocator('iframe[name="editor-canvas"]')
  await canvas.getByRole('textbox', { name: 'Add title' }).fill('Carsua e2e')

  await insertBlock(page, 'Carsua vehicle check')
  await insertBlock(page, 'Carsua brands by region')

  // Both previews are the server render; the table holds the stub's numbers, not the registry's.
  await expect(canvas.getByText('Check a vehicle by plate number or VIN')).toBeVisible()
  await expect(canvas.getByRole('row', { name: 'Kyiv TOYOTA 11.0%' })).toBeVisible()

  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page
    .getByRole('region', { name: 'Editor publish' })
    .getByRole('button', { name: 'Publish', exact: true })
    .click()
  await page.waitForFunction(() => {
    const editor = window.wp.data.select('core/editor')
    return editor.isCurrentPostPublished() && !editor.isSavingPost()
  })
  const permalink = await page.evaluate(() => window.wp.data.select('core/editor').getPermalink())

  await page.goto(permalink)
  await expect(page.getByRole('row', { name: 'Kyiv TOYOTA 11.0%' })).toBeVisible()
  await submitCheck(page, page.locator('form[data-carsua-check]'))
})

test('the shortcode form opens carsua.app', async ({ page }) => {
  await page.goto('/carsua-check/')
  // The blueprint's page holds the block first, then the shortcode.
  const forms = page.locator('form[data-carsua-check]')
  await expect(forms).toHaveCount(2)
  await submitCheck(page, forms.last())
})

import { expect, test } from '../fixtures/test.ts'

// Default locale of the Playwright browser is en-US, so pin ua explicitly: the starting language comes from navigator.language.
test.use({ locale: 'uk-UA' })

test('language switch ua -> en -> ru loads the i18n chunks and changes visible text', async ({ page, problems }) => {
  const packRequests: string[] = []
  page.on('request', r => {
    const { pathname } = new URL(r.url())
    if (/_i18n_(ua|en|ru)-core-[^/]*.js$/.test(pathname)) packRequests.push(pathname)
  })

  await page.goto('/')
  const search = page.getByRole('textbox')
  await expect(search).toHaveAttribute('placeholder', 'Номерний знак, VIN, модель авто або тема')

  const switchTo = async (label: string): Promise<void> => {
    await page.getByRole('button', { name: /menu|меню/i }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
  }

  await switchTo('English')
  await expect(search).toHaveAttribute('placeholder', 'Plate, VIN, car model or topic')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await switchTo('Русский')
  await expect(search).toHaveAttribute('placeholder', 'Номерной знак, VIN, модель авто или тема')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')

  expect(new Set(packRequests).size, `core packs fetched: ${packRequests.join(', ')}`).toBeGreaterThanOrEqual(3)
  expect(await problems.cspViolations()).toEqual([])
  expect(problems.pageErrors).toEqual([])
})

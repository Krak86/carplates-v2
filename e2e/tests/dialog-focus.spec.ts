import { signIn } from '../fixtures/auth.ts'
import { expect, test } from '../fixtures/test.ts'

/**
 * Real-browser Tab walk of a native-<dialog> modal (docs/accessibility-plan.md Step 4): Tab and Shift+Tab never leave the dialog,
 * Escape closes it and focus returns to the control that opened it. jsdom cannot show this (its showModal is a polyfill).
 * The account menu is hidden on narrow screens (the drawer has its own entry), so this runs on the desktop project only.
 */
test('sign-out dialog traps Tab, closes on Escape and returns focus', async ({ page, context, baseURL, isMobile }) => {
  test.skip(isMobile, 'account menu popover is desktop-only')
  await signIn(context, baseURL as string)
  await page.goto('/')

  await page.getByRole('button', { name: 'Account' }).click()
  const opener = page.getByRole('button', { name: /sign out/i })
  await opener.click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()

  // A modal <dialog> lets Tab pass through the browser UI (activeElement is then body); what must never happen is focus on a page element outside it.
  const insideDialog = (): Promise<boolean> =>
    page.evaluate(() => {
      const el = document.activeElement
      return !el || el === document.body || !!el.closest('dialog[open]')
    })
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(await insideDialog(), `Tab ${i + 1} left the dialog`).toBe(true)
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await insideDialog(), `Shift+Tab ${i + 1} left the dialog`).toBe(true)
  }

  // The walk may end in the browser UI; a user pressing Escape is in the dialog.
  await dialog.getByRole('button').first().focus()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

import { expect, test } from '../fixtures/test.ts'

// Chrome records from a generated beep and grants the permission by itself; the speech API is mocked, so no `asr` container.
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['microphone'],
  // `page.route` does not see requests made through a service worker.
  serviceWorkers: 'block'
})

test.describe('voice input', () => {
  test('the microphone fills the search field without searching', async ({ page, problems }) => {
    let upload = ''
    await page.route('**/api/speech/status', route => route.fulfill({ json: { enabled: true } }))
    await page.route('**/api/speech/transcribe?*', route => {
      upload = route.request().url()
      return route.fulfill({ json: { text: 'номер а а 1234 в в', query: 'АА1234ВВ' } })
    })
    await page.goto('/')

    const mic = page.getByRole('button', { name: 'Voice input', exact: true })
    await mic.click()
    await expect(mic).toHaveAttribute('aria-pressed', 'true')
    // Long enough for the recorder to keep the clip.
    await expect(page.getByText(/^[2-9] s$/)).toBeVisible()
    await mic.click()

    await expect(page.getByRole('textbox', { name: /plate|VIN/i })).toHaveValue('АА1234ВВ')
    await expect(page).toHaveURL(/\/$/)
    expect(upload).toContain('lang=en')
    expect(await problems.cspViolations()).toEqual([])
    expect(problems.pageErrors).toEqual([])
  })

  test('the chat sends dictated speech by itself', async ({ page, problems }) => {
    let asked = ''
    await page.route('**/api/speech/status', route => route.fulfill({ json: { enabled: true } }))
    await page.route('**/api/speech/transcribe?*', route => route.fulfill({ json: { text: 'is my car recalled' } }))
    await page.route('**/api/chat/status', route => route.fulfill({ json: { enabled: true } }))
    await page.route('**/api/chat', route => {
      asked = route.request().postData() ?? ''
      const body = [{ type: 'token', text: 'Hello there' }, { type: 'done' }]
        .map(event => `data: ${JSON.stringify(event)}\n\n`)
        .join('')
      return route.fulfill({ status: 200, contentType: 'text/event-stream', body })
    })
    await page.goto('/')
    await page.locator('button[aria-label]', { hasText: '💬' }).click()

    const dialog = page.getByRole('dialog')
    const mic = dialog.getByRole('button', { name: 'Voice input', exact: true })
    await mic.click()
    await expect(mic).toHaveAttribute('aria-pressed', 'true')
    await expect(dialog.getByText(/^[2-9] s$/)).toBeVisible()
    await mic.click()

    await expect(dialog.getByText('Hello there')).toBeVisible()
    expect(asked).toContain('is my car recalled')
    expect(problems.pageErrors).toEqual([])
  })

  test('no microphone while the speech service is off', async ({ page }) => {
    await page.route('**/api/speech/status', route => route.fulfill({ json: { enabled: false } }))
    const status = page.waitForResponse('**/api/speech/status')
    await page.goto('/')
    await status
    await expect(page.getByRole('button', { name: 'Voice input', exact: true })).toHaveCount(0)
  })
})

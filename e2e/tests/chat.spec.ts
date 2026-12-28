import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

import { expect, test } from '../fixtures/test.ts'

/**
 * AI chat drawer (docs/ai-chat-plan.md section 5) against mocked routes, so it needs no Gemini key and no AI_CHAT_FAKE:
 * status, then a `POST /api/chat` answered with an SSE body (tool row, tokens, source chip), a 429 and `disabled`.
 */
const frame = (event: object): string => `data: ${JSON.stringify(event)}\n\n`
const ANSWER = [
  { type: 'tool_start', name: 'lookup_plate' },
  { type: 'tool_end', name: 'lookup_plate' },
  { type: 'token', text: 'Hello ' },
  { type: 'token', text: 'there' },
  { type: 'sources', sources: [{ title: 'Help page', url: '/about' }] },
  { type: 'done' }
]

async function mockStatus(page: Page, status: { enabled: boolean; reason?: string }): Promise<void> {
  await page.route('**/api/chat/status', route => route.fulfill({ json: status }))
}

async function ask(page: Page, text: string): Promise<void> {
  await page.locator('button[aria-label]', { hasText: '💬' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox')).toBeFocused()
  await dialog.getByRole('textbox').fill(text)
  await dialog.getByRole('textbox').press('Enter')
}

test('streams an answer with a tool row and a source chip, axe clean', async ({ page }) => {
  await mockStatus(page, { enabled: true })
  await page.route('**/api/chat', route =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ANSWER.map(frame).join('') })
  )
  await page.goto('/')
  await ask(page, 'hi')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Hello there')).toBeVisible()
  await expect(dialog.getByText(/✓/)).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Help page' })).toHaveAttribute('href', '/about')
  const results = await new AxeBuilder({ page }).include('dialog[open]').analyze()
  expect(results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  // Conversations autosave, so closing needs no confirmation.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('shows a colleague joining; "?" opens inside the dialog and Escape closes only it', async ({ page }) => {
  const events = [
    { type: 'model', kind: 'local', name: 'Gemma 4 E2B' },
    { type: 'model', kind: 'cloud', name: 'gemini-x', fallback: 'slow' },
    { type: 'token', text: 'From the colleague' },
    { type: 'done' }
  ]
  await mockStatus(page, { enabled: true })
  await page.route('**/api/chat', route =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: events.map(frame).join('') })
  )
  await page.goto('/')
  await ask(page, 'hi')
  const dialog = page.getByRole('dialog')
  const helper = dialog.getByTestId('chat-handover')
  await expect(helper.getByText('From the colleague')).toBeVisible()
  const results = await new AxeBuilder({ page }).include('dialog[open]').analyze()
  expect(results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  await helper.getByRole('button', { name: /About the model|Про модель|О модели/ }).click()
  // Playwright's click fails on a panel behind the inert page, so this also proves it renders inside the dialog.
  const panel = dialog.getByRole('tooltip')
  await expect(panel).toBeInViewport({ ratio: 1 })
  await panel.getByText('gemini-x').click()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(dialog).toBeVisible()
})

test('Stop keeps the partial answer and offers Retry', async ({ page }) => {
  await mockStatus(page, { enabled: true })
  await page.route('**/api/chat', () => new Promise<void>(() => {})) // never answers: the stream stays open
  await page.goto('/')
  await ask(page, 'hi')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Stop|Зупинити|Остановить/ }).click()
  await expect(dialog.getByRole('button', { name: /Retry|Повторити|Повторить/ })).toBeVisible()
})

test('429 shows a friendly message and locks the input', async ({ page }) => {
  await mockStatus(page, { enabled: true })
  await page.route('**/api/chat', route => route.fulfill({ status: 429, json: { message: 'throttled' } }))
  await page.goto('/')
  await ask(page, 'hi')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByRole('textbox')).toBeDisabled()
})

test('no launcher when the status is disabled or region-blocked', async ({ page }) => {
  await mockStatus(page, { enabled: false, reason: 'region' })
  await page.goto('/')
  await expect(page.getByRole('searchbox').or(page.getByRole('textbox')).first()).toBeVisible()
  await expect(page.locator('button[aria-label]', { hasText: '💬' })).toHaveCount(0)
})

test('an invalid plate offers "Ask the assistant", which prefills the input without sending', async ({ page }) => {
  await mockStatus(page, { enabled: true })
  let sent = 0
  await page.route('**/api/chat', route => {
    sent++
    return route.fulfill({ status: 200, contentType: 'text/event-stream', body: frame({ type: 'done' }) })
  })
  await page.goto('/AA0001BB')
  // The launcher has the same name; the link under the not-found card comes first in the DOM.
  const asks = page.getByRole('button', { name: /Ask the assistant|Запитати помічника|Спросить помощника/ })
  await expect(asks).toHaveCount(2)
  await asks.first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('textbox')).not.toHaveValue('')
  await expect(dialog.getByRole('textbox')).toBeFocused()
  expect(sent).toBe(0)
})

test('no "Ask the assistant" link under a not-found result when the chat is disabled', async ({ page }) => {
  await mockStatus(page, { enabled: false, reason: 'disabled' })
  await page.goto('/AA0001BB')
  await expect(page.getByText(/AA0001BB/).first()).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Ask the assistant|Запитати помічника|Спросить помощника/ })
  ).toHaveCount(0)
})

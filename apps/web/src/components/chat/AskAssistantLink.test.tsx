import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import { useUiStore } from '@/store/ui-store'
import { expectNoA11yViolations } from '@/test/axe'

import AskAssistantLink from './AskAssistantLink'

await i18nReady

function renderLink(question: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AskAssistantLink question={question} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const statusResponse = (body: object, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('AskAssistantLink', () => {
  beforeEach(() => useUiStore.setState({ chatOpen: false, chatPrefill: '' }))
  afterEach(() => vi.unstubAllGlobals())

  it('renders nothing while the chat is disabled', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(statusResponse({ enabled: false, reason: 'region' })))
    const { container } = renderLink('hello')
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when the status request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(statusResponse({}, 500)))
    const { container } = renderLink('hello')
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the drawer with a masked prefill on click, axe clean', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(statusResponse({ enabled: true })))
    const { container } = renderLink('why not AA1234BB')
    const button = await screen.findByRole('button', { name: /Ask the assistant|Запитати помічника/ })
    await expectNoA11yViolations(container)
    fireEvent.click(button)
    const { chatOpen, chatPrefill } = useUiStore.getState()
    expect(chatOpen).toBe(true)
    expect(chatPrefill).not.toContain('AA1234BB')
    expect(chatPrefill.startsWith('why not')).toBe(true)
  })
})

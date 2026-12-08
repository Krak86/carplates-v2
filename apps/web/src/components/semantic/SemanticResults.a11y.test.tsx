import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import { ApiError } from '@/lib/api'
import * as api from '@/lib/api'
import { expectNoA11yViolations } from '@/test/axe'

import SemanticResults from './SemanticResults'

await i18nReady

const hit = {
  docId: 'catalog/volkswagen/golf',
  source: 'catalog' as const,
  title: 'Volkswagen Golf',
  snippet: 'Volkswagen Golf, hatchback',
  url: '/cars/volkswagen/golf',
  distance: 0.12
}

function renderResults(q = 'brake recall Golf') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SemanticResults q={q} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('SemanticResults', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('shows typed cards linking to existing routes, axe clean', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockResolvedValue({ q: 'x', lang: 'ua', hits: [hit], miss: false })
    const { container } = renderResults()
    const link = await screen.findByRole('link', { name: 'Volkswagen Golf' })
    expect(link).toHaveAttribute('href', '/cars/volkswagen/golf')
    await expectNoA11yViolations(container)
  })

  it('on a miss shows "not found" first and the hits as suggestions', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockResolvedValue({ q: 'x', lang: 'ua', hits: [hit], miss: true })
    const { container } = renderResults('zzzz qqqq')
    const text = (await screen.findByRole('link', { name: 'Volkswagen Golf' })).closest('section')?.textContent ?? ''
    expect(text.indexOf('zzzz qqqq')).toBeGreaterThanOrEqual(0)
    expect(text.indexOf('zzzz qqqq')).toBeLessThan(text.indexOf('Volkswagen Golf'))
    await expectNoA11yViolations(container)
  })

  it('shows a friendly state for a 503', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockRejectedValue(new ApiError(503, 'busy'))
    renderResults()
    expect(await screen.findByText(/недоступний|unavailable/i)).toBeInTheDocument()
  })
})

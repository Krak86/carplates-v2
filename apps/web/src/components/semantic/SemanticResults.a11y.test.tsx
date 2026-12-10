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

const noFaults = { q: 'x', lang: 'ua' as const, hits: [], miss: true, resolved: null }

/** The home search asks twice: the unfiltered answer and `source=mot`. */
function mockAnswers(main: { hits: (typeof hit)[]; miss: boolean }, faults: object = noFaults) {
  return vi
    .spyOn(api, 'getSemanticSearch')
    .mockImplementation(async (_q, _lang, _signal, scope) =>
      scope?.source === 'mot' ? (faults as never) : { q: 'x', lang: 'ua', ...main }
    )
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
    mockAnswers({ hits: [hit], miss: false })
    const { container } = renderResults()
    const link = await screen.findByRole('link', { name: 'Volkswagen Golf' })
    expect(link).toHaveAttribute('href', '/cars/volkswagen/golf')
    await expectNoA11yViolations(container)
  })

  it('on a miss shows "not found" first and the hits as suggestions', async () => {
    mockAnswers({ hits: [hit], miss: true })
    const { container } = renderResults('zzzz qqqq')
    const text = (await screen.findByRole('link', { name: 'Volkswagen Golf' })).closest('section')?.textContent ?? ''
    expect(text.indexOf('zzzz qqqq')).toBeGreaterThanOrEqual(0)
    expect(text.indexOf('zzzz qqqq')).toBeLessThan(text.indexOf('Volkswagen Golf, hatchback'))
    await expectNoA11yViolations(container)
  })

  it('puts a "Common faults" card with the UK caveat first, even when the main answer is a miss', async () => {
    const faultHit = {
      docId: 'mot/volkswagen/golf/b3',
      source: 'mot' as const,
      title: 'Volkswagen Golf: 100 000 km',
      snippet: 'Failed 30%',
      url: '/cars/volkswagen/golf?section=faults&tab=b3',
      distance: 0.2
    }
    mockAnswers(
      { hits: [hit], miss: true },
      {
        q: 'x',
        lang: 'ua',
        hits: [faultHit],
        miss: false,
        resolved: { models: ['volkswagen/golf'], km: 100000, band: 3, symptoms: 'brakes' }
      }
    )
    const { container } = renderResults('Golf 100000 km brakes')
    const link = await screen.findByRole('link', { name: 'Volkswagen Golf: 100 000 km' })
    expect(link).toHaveAttribute('href', '/cars/volkswagen/golf?section=faults&tab=b3')
    expect(screen.getByText('UK')).toBeInTheDocument()
    expect(screen.getByText(/британськ|UK inspections/i)).toBeInTheDocument()
    const text = link.closest('ul')?.textContent ?? ''
    expect(text.indexOf('Volkswagen Golf: 100 000 km')).toBeLessThan(text.indexOf('Volkswagen Golf, hatchback'))
    await expectNoA11yViolations(container)
  })

  it('shows a friendly state for a 503', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockRejectedValue(new ApiError(503, 'busy'))
    renderResults()
    expect(await screen.findByText(/недоступний|unavailable/i)).toBeInTheDocument()
  })

  it('shows a wait message for a 429, not the generic error', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockRejectedValue(new ApiError(429, 'Too Many Requests'))
    renderResults()
    expect(await screen.findByText(/30 с|30 s/)).toBeInTheDocument()
  })
})

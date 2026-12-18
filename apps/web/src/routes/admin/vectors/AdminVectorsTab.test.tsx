import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminVectorsResponse } from '@carplates/shared'

import { ApiError } from '@/lib/api'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'
import AdminVectorsTab from './AdminVectorsTab'
import { canSearch, formatDistance, isPastCutoff, parseFilters, summaryCutoff } from './helpers'

await i18nReady

const api = vi.hoisted(() => ({ getAdminVectors: vi.fn(), getAdminVectorMisses: vi.fn() }))

vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAdminVectors: api.getAdminVectors,
  getAdminVectorMisses: api.getAdminVectorMisses
}))

const hit = (chunkId: number, distance: number): AdminVectorsResponse['hits'][number] => ({
  rank: chunkId,
  chunkId,
  docId: `help/doc-${chunkId}`,
  source: 'help',
  title: `Doc ${chunkId}`,
  snippet: `Snippet ${chunkId}`,
  url: null,
  distance,
  model: 'Xenova/multilingual-e5-small'
})

const answer = (over: Partial<AdminVectorsResponse> = {}): AdminVectorsResponse => ({
  q: 'plate prefix',
  lang: 'en',
  model: 'Xenova/multilingual-e5-small',
  missDistance: 0.185,
  wouldMiss: false,
  hits: [hit(1, 0.123456), hit(2, 0.2)],
  ilike: [{ chunkId: 1, docId: 'help/doc-1', source: 'help', title: 'Doc 1', snippet: 'Snippet 1', url: null }],
  ...over
})

function renderTab(url = '/admin?tab=vectors&q=plate%20prefix&lang=en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <AdminVectorsTab />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('AdminVectorsTab', () => {
  beforeEach(() => {
    api.getAdminVectors.mockReset()
    api.getAdminVectorMisses.mockReset()
    api.getAdminVectorMisses.mockResolvedValue({
      misses: [{ queryNorm: 'zzzz qqqq', lang: 'en', hits: 3, bestScore: 0.2, lastSeen: '2026-12-01T10:00:00.000Z' }]
    })
  })

  it('shows raw distances, marks hits past the cutoff in text, ILIKE overlap and the summary', async () => {
    api.getAdminVectors.mockResolvedValue(answer())
    const { container } = renderTab()

    const table = await screen.findByRole('table', { name: 'Nearest chunks by vector' })
    const rows = within(table).getAllByRole('row')
    expect(within(rows[1]!).getByText('0.1235')).toBeTruthy()
    expect(within(rows[1]!).getByText('yes')).toBeTruthy()
    expect(within(rows[2]!).getByText('0.2000')).toBeTruthy()
    expect(within(rows[2]!).getByText('past cutoff')).toBeTruthy()
    expect(within(rows[2]!).getByText('no')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Best distance: 0.1235, miss cutoff: 0.195')
    expect(screen.getByRole('status').textContent).toContain('Public search: match.')
    expect(screen.getByText('also in the vector hits')).toBeTruthy()
    expect(api.getAdminVectors).toHaveBeenCalledWith({ q: 'plate prefix', lang: 'en', source: undefined })
    expect(await screen.findByText('zzzz qqqq')).toBeTruthy()
    await expectNoA11yViolations(container)
  })

  it('flags a miss and lists the corpus gaps', async () => {
    api.getAdminVectors.mockResolvedValue(answer({ wouldMiss: true, hits: [hit(1, 0.2)], ilike: [] }))
    renderTab()
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Public search: miss.'))
    expect(screen.getByText('ILIKE found nothing.')).toBeTruthy()
  })

  it('prints the cutoff of the best hit source, not the global one', async () => {
    api.getAdminVectors.mockResolvedValue(answer({ hits: [{ ...hit(1, 0.14), source: 'catalog' }] }))
    renderTab()
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('miss cutoff: 0.152'))
  })

  it('does not query for text shorter than 2 characters and shows the hint', async () => {
    renderTab('/admin?tab=vectors&q=a&lang=en')
    expect(await screen.findByText('Type at least 2 characters and press Search.')).toBeTruthy()
    expect(api.getAdminVectors).not.toHaveBeenCalled()
  })

  it('says so when the model is unavailable (503)', async () => {
    api.getAdminVectors.mockRejectedValue(new ApiError(503, 'busy'))
    renderTab()
    expect((await screen.findByRole('alert')).textContent).toContain('embedding model is unavailable')
  })

  it('searches the typed text on submit with the chosen language and source', async () => {
    api.getAdminVectors.mockResolvedValue(answer())
    renderTab('/admin?tab=vectors')
    fireEvent.change(screen.getByLabelText('Query (free text)'), { target: { value: 'tow hitch' } })
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'help' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() =>
      expect(api.getAdminVectors).toHaveBeenCalledWith({ q: 'tow hitch', lang: 'ua', source: 'help' })
    )
  })
})

describe('helpers', () => {
  it('re-validates URL params and falls back to defaults', () => {
    expect(parseFilters(new URLSearchParams('q=%20a%20%20b&lang=de&source=x'))).toEqual({
      q: 'a b',
      lang: 'ua',
      source: undefined
    })
    expect(parseFilters(new URLSearchParams('q=golf&lang=ru&source=catalog'))).toEqual({
      q: 'golf',
      lang: 'ru',
      source: 'catalog'
    })
    expect(parseFilters(new URLSearchParams(`q=${'x'.repeat(300)}`)).q).toHaveLength(200)
  })

  it('compares against the cutoff of the hit source strictly and formats 4 decimals', () => {
    expect(isPastCutoff('catalog', 0.152)).toBe(false)
    expect(isPastCutoff('catalog', 0.1521)).toBe(true)
    expect(isPastCutoff('help', 0.195)).toBe(false)
    expect(isPastCutoff('help', 0.1951)).toBe(true)
    expect(summaryCutoff({ source: 'help' })).toBe('0.195')
    expect(summaryCutoff({ source: 'recall' })).toBe('0.152')
    expect(summaryCutoff(undefined)).toBe('-')
    expect(formatDistance(0.1)).toBe('0.1000')
    expect(canSearch(' a ')).toBe(false)
    expect(canSearch('ab')).toBe(true)
  })
})

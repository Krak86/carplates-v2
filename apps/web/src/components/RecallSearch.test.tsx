import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RecallSearch from '@/components/RecallSearch'
import { i18nReady } from '@/i18n'
import * as api from '@/lib/api'

await i18nReady

const hit = (docId: string, title: string) => ({
  docId,
  source: 'recall' as const,
  title,
  snippet: `${title} snippet`,
  url: null,
  distance: 0.12
})
const answer = (hits: ReturnType<typeof hit>[], miss = false) => ({ q: 'brakes', lang: 'ua' as const, hits, miss })

function renderSearch(onShow = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RecallSearch modelKey="volkswagen/golf" rdwCodes={['R1']} caCodes={['2019-1']} onShow={onShow} />
    </QueryClientProvider>
  )
  return onShow
}

const type = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } })

beforeEach(() => vi.restoreAllMocks())
afterEach(cleanup)

describe('RecallSearch', () => {
  it('does not search below 3 characters', async () => {
    const spy = vi.spyOn(api, 'getSemanticSearch').mockResolvedValue(answer([]))
    renderSearch()
    type('br')
    await new Promise(r => setTimeout(r, 600))
    expect(spy).not.toHaveBeenCalled()
  })

  it('shows the empty line for no hits and for a miss answer (its hits stay hidden)', async () => {
    const spy = vi.spyOn(api, 'getSemanticSearch').mockResolvedValueOnce(answer([]))
    renderSearch()
    type('brakes')
    expect(await screen.findByText(/No matching recalls found|Відповідних відкликань/)).toBeInTheDocument()
    expect(spy).toHaveBeenCalledWith('brakes', expect.any(String), expect.anything(), {
      source: 'recall',
      forModel: 'volkswagen/golf'
    })

    spy.mockResolvedValueOnce(answer([hit('recall/rdw/R1', 'Weak match')], true))
    type('airbag')
    expect(await screen.findByText(/No matching recalls found|Відповідних відкликань/)).toBeInTheDocument()
    expect(screen.queryByText('Weak match')).toBeNull()
  })

  it('jumps only for campaigns that are in the loaded lists', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockResolvedValue(
      answer([hit('recall/rdw/R1', 'In list'), hit('recall/ca/9999', 'Not in list')])
    )
    const onShow = renderSearch()
    type('brakes')
    expect(await screen.findByText('In list')).toBeInTheDocument()
    expect(screen.getByText('Not in list')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    fireEvent.click(buttons[0]!)
    expect(onShow).toHaveBeenCalledWith({ market: 'rdw', code: 'R1' })
  })

  it('shows a quiet line on a 503', async () => {
    vi.spyOn(api, 'getSemanticSearch').mockRejectedValue(new api.ApiError(503, 'unavailable'))
    renderSearch()
    type('brakes')
    expect(await screen.findByText(/unavailable right now|недоступний/)).toBeInTheDocument()
  })
})

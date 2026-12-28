import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminChatQualityResponse } from '@carplates/shared'

import { ApiError } from '@/lib/api'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'
import AdminChatQualityTab from './AdminChatQualityTab'
import { formatMs, formatPercent, parseDays, percent, qualityRates, shortId } from './helpers'

await i18nReady

const api = vi.hoisted(() => ({ getAdminChatQuality: vi.fn(), getAdminAiUsage: vi.fn() }))

vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAdminChatQuality: api.getAdminChatQuality,
  getAdminAiUsage: api.getAdminAiUsage
}))

const ID = '3f1c2a9e-1111-4222-8333-444455556666'

const totals = {
  answers: 10,
  rated: 4,
  up: 3,
  down: 1,
  errors: 2,
  withSources: 8,
  citedClicks: 2,
  toolCalls: 5,
  toolErrors: 1,
  p50FirstToken: 400,
  p95FirstToken: 1500,
  p50Done: 3000,
  p95Done: 8000
}

const answer = (over: Partial<AdminChatQualityResponse> = {}): AdminChatQualityResponse => ({
  days: 30,
  totals,
  byDay: [{ day: '2026-12-11', answers: 10, up: 3, down: 1, errors: 2, citedClicks: 2 }],
  errorsByDay: [{ day: '2026-12-11', code: 'unavailable', count: 2 }],
  downvoted: [
    {
      id: ID,
      day: '2026-12-11',
      lang: 'ua',
      reason: 'wrong',
      chunkIds: ['help/a', 'catalog/b'],
      tools: [{ name: 'plate', ms: 40, ok: false }],
      msFirstToken: 400,
      msDone: null
    }
  ],
  mode: 'local_first',
  byProvider: [{ provider: 'local', answers: 10, p50FirstToken: 3500 }],
  fallbacks: [{ reason: 'live_data', count: 4 }],
  ...over
})

function renderTab(url = '/admin?tab=quality') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <AdminChatQualityTab />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('AdminChatQualityTab', () => {
  beforeEach(() => {
    api.getAdminChatQuality.mockReset()
    api.getAdminChatQuality.mockResolvedValue(answer())
    api.getAdminAiUsage.mockReset()
    api.getAdminAiUsage.mockResolvedValue({ days: 30, budget: 400, today: '2026-12-11', totals: {}, byDay: [] })
  })

  it('shows the stats and the three tables, with no message text anywhere', async () => {
    const { container } = renderTab()
    expect(await screen.findByText('3 / 1')).toBeTruthy()
    expect(api.getAdminChatQuality).toHaveBeenCalledWith(30)
    expect(screen.getByText('400 ms / 1500 ms')).toBeTruthy()
    expect(screen.getByText('20%')).toBeTruthy() // tool errors 1 of 5
    expect(screen.getByText('25%')).toBeTruthy() // clicks 2 of 8
    expect(screen.getByRole('table', { name: /^by day$/i })).toBeTruthy()
    expect(within(screen.getByRole('table', { name: /errors by day/i })).getByText('unavailable')).toBeTruthy()
    expect(screen.getByText('Current mode: Local, then Gemini')).toBeTruthy()
    expect(within(screen.getByRole('table', { name: /answers by model/i })).getByText('3500 ms')).toBeTruthy()
    expect(within(screen.getByRole('table', { name: /fallback reasons/i })).getByText('Live data needed')).toBeTruthy()
    const down = screen.getByRole('table', { name: /down-voted/i })
    expect(within(down).getByText(/3f1c2a9e/)).toBeTruthy()
    expect(within(down).getByText('Incorrect')).toBeTruthy()
    expect(within(down).getByText('help/a, catalog/b')).toBeTruthy()
    expect(within(down).getByText(/plate 40 ms/)).toBeTruthy()
    expect(within(down).getByText('failed')).toBeTruthy()
    expect(container.textContent).not.toContain('admin.quality')
    await expectNoA11yViolations(container)
  })

  it('refetches for another window and keeps it in the URL', async () => {
    renderTab('/admin?tab=quality&qdays=7')
    await screen.findByText('3 / 1')
    expect(api.getAdminChatQuality).toHaveBeenCalledWith(7)
    fireEvent.change(screen.getByLabelText('Window'), { target: { value: '90' } })
    await waitFor(() => expect(api.getAdminChatQuality).toHaveBeenCalledWith(90))
  })

  it('says so when nothing was traced', async () => {
    api.getAdminChatQuality.mockResolvedValue(
      answer({ totals: { ...totals, answers: 0, rated: 0, up: 0, down: 0 }, byDay: [], errorsByDay: [], downvoted: [] })
    )
    const { container } = renderTab()
    expect(await screen.findByText(/No answers were traced in the last 30 days/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    await expectNoA11yViolations(container)
  })

  it('has per-section empty states and dashes for unknown rates', async () => {
    api.getAdminChatQuality.mockResolvedValue(
      answer({
        totals: {
          ...totals,
          rated: 0,
          up: 0,
          down: 0,
          toolCalls: 0,
          toolErrors: 0,
          withSources: 0,
          p50FirstToken: null,
          p95FirstToken: null
        },
        errorsByDay: [],
        downvoted: []
      })
    )
    renderTab()
    expect(await screen.findByText('No errors in this window.')).toBeTruthy()
    expect(screen.getByText('No down-voted answers in this window.')).toBeTruthy()
    expect(screen.getByText('- / -')).toBeTruthy()
    expect(screen.queryByRole('table', { name: /errors by day/i })).toBeNull()
  })

  it('shows an alert when the request fails', async () => {
    api.getAdminChatQuality.mockRejectedValue(new ApiError(500, 'boom'))
    renderTab()
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('chat quality helpers', () => {
  it('parseDays accepts only the offered windows', () => {
    expect(parseDays(new URLSearchParams('qdays=7'))).toBe(7)
    expect(parseDays(new URLSearchParams('qdays=90'))).toBe(90)
    for (const bad of ['', 'qdays=0', 'qdays=45', 'qdays=x']) expect(parseDays(new URLSearchParams(bad))).toBe(30)
  })

  it('percent, formats and rates', () => {
    expect(percent(1, 3)).toBe(33)
    expect(percent(1, 0)).toBeNull()
    expect(formatPercent(null)).toBe('-')
    expect(formatPercent(5)).toBe('5%')
    expect(formatMs(null)).toBe('-')
    expect(formatMs(12)).toBe('12 ms')
    expect(shortId(ID)).toBe('3f1c2a9e')
    expect(qualityRates(totals)).toEqual({ downShare: 25, toolErrorRate: 20, clickThrough: 25 })
  })
})

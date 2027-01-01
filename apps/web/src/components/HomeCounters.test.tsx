import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import i18n, { i18nReady } from '@/i18n'

await i18nReady

const api = vi.hoisted(() => ({ getDataStatus: vi.fn() }))
vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  ...api
}))

import HomeCounters from '@/components/HomeCounters'

function renderCounters(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomeCounters />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('HomeCounters', () => {
  afterEach(cleanup)

  it('links to /data-status with the record count and where the data ends', async () => {
    await i18n.changeLanguage('en')
    api.getDataStatus.mockResolvedValue({ counts: { plates: 20_500_000 }, registry: { lastDate: '2026-11-30' } })
    renderCounters()
    const link = await screen.findByRole('link')
    expect(link.getAttribute('href')).toBe('/data-status')
    expect(link.textContent).toContain('20.5M')
    expect(link.textContent).toContain('November 2026')
  })

  it('shows nothing when the request fails', async () => {
    api.getDataStatus.mockRejectedValue(new Error('offline'))
    renderCounters()
    await waitFor(() => expect(api.getDataStatus).toHaveBeenCalled())
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('shows nothing without a registry date', async () => {
    api.getDataStatus.mockClear()
    api.getDataStatus.mockResolvedValue({ counts: { plates: 10 }, registry: { lastDate: null } })
    renderCounters()
    await waitFor(() => expect(api.getDataStatus).toHaveBeenCalled())
    expect(screen.queryByRole('link')).toBeNull()
  })
})

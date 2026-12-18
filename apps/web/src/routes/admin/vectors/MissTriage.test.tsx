import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminVectorMiss } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'
import MissTriage from './MissTriage'

await i18nReady

const api = vi.hoisted(() => ({
  getAdminVectorMisses: vi.fn(),
  putAdminMissLabels: vi.fn(),
  putAdminMissPromote: vi.fn()
}))

vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAdminVectorMisses: api.getAdminVectorMisses,
  putAdminMissLabels: api.putAdminMissLabels,
  putAdminMissPromote: api.putAdminMissPromote
}))

const miss = (q: string, over: Partial<AdminVectorMiss> = {}): AdminVectorMiss => ({
  queryNorm: q,
  lang: 'en',
  hits: 2,
  bestScore: 0.2,
  lastSeen: '2026-12-01T10:00:00.000Z',
  triageLabel: null,
  ...over
})

const onPick = vi.fn()

function renderQueue() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MissTriage onPick={onPick} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const rowOf = (q: string): HTMLElement => screen.getByText(q).closest('tr') as HTMLElement

describe('MissTriage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAdminVectorMisses.mockResolvedValue({ misses: [miss('alpha'), miss('beta'), miss('gamma')] })
    api.putAdminMissLabels.mockResolvedValue({ updated: 1 })
    api.putAdminMissPromote.mockResolvedValue({ updated: 1 })
  })

  it('has no axe violations', async () => {
    const { container } = renderQueue()
    await screen.findByText('alpha')
    await expectNoA11yViolations(container)
  })

  it('a digit labels the focused row, moves on, and Ctrl+Z restores it', async () => {
    renderQueue()
    const alpha = await screen.findByText('alpha')
    const grid = screen.getByRole('grid')
    rowOf('alpha').focus()
    fireEvent.keyDown(alpha, { key: '2' })
    await waitFor(() =>
      expect(api.putAdminMissLabels).toHaveBeenCalledWith({
        items: [{ queryNorm: 'alpha', lang: 'en', label: 'needs_chunk' }]
      })
    )
    expect(rowOf('alpha')).toHaveTextContent('Needs help chunk')
    expect(rowOf('beta')).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(grid, { key: 'z', ctrlKey: true })
    await waitFor(() =>
      expect(api.putAdminMissLabels).toHaveBeenLastCalledWith({
        items: [{ queryNorm: 'alpha', lang: 'en', label: null }]
      })
    )
    await waitFor(() => expect(rowOf('alpha')).not.toHaveTextContent('Needs help chunk'))
  })

  it('Shift+arrow selects a range and one digit labels all of it in one call', async () => {
    renderQueue()
    await screen.findByText('alpha')
    const grid = screen.getByRole('grid')
    rowOf('alpha').focus()
    fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true })
    fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true })
    await waitFor(() => expect(rowOf('gamma')).toHaveAttribute('aria-selected', 'true'))
    fireEvent.keyDown(grid, { key: '5' })
    await waitFor(() => expect(api.putAdminMissLabels).toHaveBeenCalledTimes(1))
    expect(api.putAdminMissLabels.mock.calls[0]?.[0].items).toHaveLength(3)
  })

  it('rolls back and shows an alert when saving fails', async () => {
    api.putAdminMissLabels.mockRejectedValue(new Error('x'))
    renderQueue()
    await screen.findByText('alpha')
    rowOf('alpha').focus()
    fireEvent.keyDown(rowOf('alpha'), { key: '1' })
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(rowOf('alpha')).not.toHaveTextContent('Off-topic')
  })

  it('P opens the promote form with the default and saves the expected prefix', async () => {
    api.getAdminVectorMisses.mockResolvedValue({
      misses: [miss('alpha', { triageLabel: 'needs_chunk', nearestDocId: 'help/en/search' })]
    })
    renderQueue()
    await screen.findByText('alpha')
    rowOf('alpha').focus()
    fireEvent.keyDown(rowOf('alpha'), { key: 'p' })
    const input = await screen.findByRole('textbox')
    expect(input).toHaveValue('help/en/search')
    fireEvent.submit(input.closest('form') as HTMLFormElement)
    await waitFor(() =>
      expect(api.putAdminMissPromote).toHaveBeenCalledWith({ queryNorm: 'alpha', lang: 'en', expect: 'help/en/search' })
    )
  })

  it('Enter opens the row query', async () => {
    renderQueue()
    await screen.findByText('alpha')
    rowOf('alpha').focus()
    fireEvent.keyDown(rowOf('alpha'), { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ queryNorm: 'alpha' }))
  })
})

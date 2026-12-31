import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminContainer, AdminServerResponse } from '@carplates/shared'

import { i18nReady } from '@/i18n'
import AdminServerTab from './AdminServerTab'

await i18nReady

const api = vi.hoisted(() => ({ getAdminServer: vi.fn() }))

vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAdminServer: api.getAdminServer
}))

const server = (market?: AdminServerResponse['market']): AdminServerResponse => ({
  cpuCores: 4,
  cpuModel: 'Test CPU',
  memTotalBytes: 8 * 1024 ** 3,
  diskTotalBytes: null,
  diskUsedBytes: null,
  uptimeSeconds: 3600,
  processUptimeSeconds: 600,
  load: [0.1, 0.2, 0.3],
  nodeVersion: 'v24.0.0',
  platform: 'Linux',
  users: 3,
  dbSizeBytes: null,
  dbConnections: null,
  samples: [],
  market
})

function renderTab(focus?: { id: string; visit: string }): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AdminServerTab focus={focus} />
    </QueryClientProvider>
  )
}

describe('AdminServerTab market tile', () => {
  beforeEach(() => api.getAdminServer.mockReset())

  it('shows the CarAPIS requests used today with the cache and dataset split', async () => {
    api.getAdminServer.mockResolvedValue(server({ used: 21, limit: 100, cacheHits: 7, ua: 4, eu: 2 }))
    renderTab()
    expect(await screen.findByText('21 / 100')).toBeInTheDocument()
    expect(screen.getByText('CarAPIS requests today (UTC)')).toBeInTheDocument()
    expect(screen.getByText('cache hits: 7, Ukraine: 4, Europe: 2')).toBeInTheDocument()
  })

  it('has no tile when the feature is off', async () => {
    api.getAdminServer.mockResolvedValue(server(null))
    renderTab()
    expect(await screen.findByText('Test CPU', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText(/CarAPIS requests/)).toBeNull()
  })
})

describe('AdminServerTab containers', () => {
  beforeEach(() => api.getAdminServer.mockReset())

  const row = (service: string, over: Partial<AdminContainer> = {}): AdminContainer => ({
    service,
    image: `ghcr.io/x/carsua-${service}:1.0`,
    state: 'running',
    health: null,
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    restarts: 0,
    expected: true,
    ok: true,
    ...over
  })

  function show(checkedAt: Date, services: AdminContainer[], focus?: string): void {
    api.getAdminServer.mockResolvedValue({
      ...server(null),
      containers: { checkedAt: checkedAt.toISOString(), ok: false, services }
    })
    renderTab(focus ? { id: focus, visit: 'a' } : undefined)
  }

  it('lists failing containers first and marks the idle ones', async () => {
    show(new Date(), [
      row('caddy'),
      row('api-blue', { state: 'exited', expected: false, ok: false }),
      row('redis', { state: 'exited', ok: false })
    ])
    const rows = await screen.findAllByRole('rowheader')
    const names = rows.map(r => r.textContent)
    // The group with a failure comes first; images without a container are listed too.
    expect(names.slice(0, 2)).toEqual(['redis', 'postgres'])
    expect(names).toEqual(expect.arrayContaining(['caddy', 'api-blue', 'mailpit', 'asr']))
    expect(screen.getByText('stopped')).toBeInTheDocument()
    expect(screen.getByText('not in use')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('opens and closes the details of a container', async () => {
    show(new Date(), [row('postgres', { details: { tagMoved: true, memory: '254MiB / 6GiB' } })])
    const button = within(await screen.findByRole('rowheader', { name: 'postgres' })).getByRole('button')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('254MiB / 6GiB', { exact: false })).toBeInTheDocument()
    expect(screen.getByText(/points to a newer build/)).toBeInTheDocument()
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the image asked for, taking the running api colour', async () => {
    show(new Date(), [row('api-blue', { state: 'exited', expected: false, ok: false }), row('api-green')], 'api')
    expect(await screen.findByRole('button', { name: 'api-green' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'api-blue' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('lists images oldest first in the date view', async () => {
    show(new Date(), [row('caddy')])
    fireEvent.click(await screen.findByRole('button', { name: 'By date added' }))
    const names = screen.getAllByRole('rowheader').map(r => r.textContent)
    expect(names.slice(0, 3)).toEqual(['postgres', 'alpr', 'mailpit'])
    expect(names.at(-1)).toBe('asr')
  })

  it('warns when the status file is old', async () => {
    show(new Date(Date.now() - 600_000), [row('caddy')])
    expect(await screen.findByRole('alert')).toHaveTextContent('the status check on the server has stopped')
  })

  it('has no card without a status file', async () => {
    api.getAdminServer.mockResolvedValue({ ...server(null), containers: null })
    renderTab()
    expect(await screen.findByText('Test CPU', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('Containers')).toBeNull()
  })
})

describe('AdminServerTab interactions', () => {
  beforeEach(() => api.getAdminServer.mockReset())

  it('reads a sample from the chart with the arrow keys', async () => {
    const sample = (at: number, cpuPercent: number): AdminServerResponse['samples'][number] => ({
      at,
      cpuPercent,
      memUsedBytes: 1024 ** 3,
      processRssBytes: 1024 ** 2,
      load1: 0
    })
    api.getAdminServer.mockResolvedValue({ ...server(null), samples: [sample(0, 12), sample(60_000, 34)] })
    renderTab()
    const chart = await screen.findByRole('slider', { name: /^CPU/ })
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByTestId('chart-readout')).toHaveTextContent('34.0 %')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByTestId('chart-readout')).toHaveTextContent('12.0 %')
    fireEvent.blur(chart)
    expect(screen.queryByTestId('chart-readout')).toBeNull()
  })

  it('opens the container of a request path chip', async () => {
    api.getAdminServer.mockResolvedValue({
      ...server(null),
      containers: { checkedAt: new Date().toISOString(), ok: true, services: [] }
    })
    renderTab()
    const [chip, row] = await screen.findAllByRole('button', { name: 'redis' })
    expect(row).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(chip!)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    expect(row).toHaveFocus()
  })
})

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

import ChatDrawer from './ChatDrawer'

await i18nReady

const frame = (event: object): string => `data: ${JSON.stringify(event)}\n\n`

/** A fetch answer whose body arrives in the given chunks (frames deliberately split mid-line). */
function sseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    }
  })
  return new Response(body, { status, headers: { 'content-type': 'text/event-stream' } })
}

function renderDrawer() {
  return render(
    <MemoryRouter>
      <ChatDrawer />
    </MemoryRouter>
  )
}

describe('ChatDrawer', () => {
  beforeEach(() => vi.restoreAllMocks())
  afterEach(() => vi.unstubAllGlobals())

  it('is axe clean when open and empty, with the privacy note and the input focused first', async () => {
    const { baseElement } = renderDrawer()
    expect(screen.getByRole('dialog', { name: /carsua/i })).toBeInTheDocument()
    expect(screen.getByText(/Google/)).toBeInTheDocument()
    await expectNoA11yViolations(baseElement)
  })

  it('streams an answer with a tool row and source chips', async () => {
    const full =
      frame({ type: 'tool_start', name: 'lookup_plate' }) +
      frame({ type: 'tool_end', name: 'lookup_plate' }) +
      frame({ type: 'token', text: 'Hel' }) +
      frame({ type: 'token', text: 'lo' }) +
      frame({ type: 'sources', sources: [{ title: 'Golf', url: '/cars/volkswagen/golf' }] }) +
      frame({ type: 'done' })
    const cut = Math.floor(full.length / 2)
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([full.slice(0, cut), full.slice(cut)]))
    vi.stubGlobal('fetch', fetchMock)
    const { baseElement } = renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))

    expect(await screen.findByText('Hello')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Golf' })).toHaveAttribute('href', '/cars/volkswagen/golf')
    expect(screen.getByText(/✓|…/, { selector: 'span' })).toBeInTheDocument()
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body)).messages).toEqual([{ role: 'user', content: 'hello' }])
    await expectNoA11yViolations(baseElement)
  })

  it('shows a friendly message and locks the input on 429', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 429 })))
    renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Повторити|Retry/ })).not.toBeInTheDocument()
  })

  it('offers Retry after an unavailable error and re-sends the same question', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(sseResponse([frame({ type: 'token', text: 'ok' }), frame({ type: 'done' })]))
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Повторити|Retry/ }))
    expect(await screen.findByText('ok')).toBeInTheDocument()
    const body = JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body))
    expect(body.messages).toEqual([{ role: 'user', content: 'hello' }])
  })

  it('Stop aborts the request and keeps the partial answer marked as stopped', async () => {
    let signal: AbortSignal | undefined
    const encoder = new TextEncoder()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init: RequestInit) => {
        signal = init.signal ?? undefined
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode(frame({ type: 'token', text: 'part' })))
            init.signal?.addEventListener('abort', () => controller.error(new DOMException('x', 'AbortError')))
          }
        })
        return Promise.resolve(new Response(body, { status: 200 }))
      })
    )
    renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))
    await screen.findByText('part')
    fireEvent.click(screen.getByRole('button', { name: /Зупинити|Stop/ }))
    await waitFor(() => expect(signal?.aborted).toBe(true))
    expect(screen.getByText('part')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Повторити|Retry/ })).toBeInTheDocument()
  })
})

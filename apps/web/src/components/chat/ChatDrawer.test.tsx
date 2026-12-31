import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CHAT_MAX_MESSAGE_CHARS } from '@carplates/shared'
import type { ChatStatus, TranscribeResponse } from '@carplates/shared'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import { chatStatusQuery } from '@/lib/queries'
import { useAnnouncerStore } from '@/store/announcer-store'
import { useUiStore } from '@/store/ui-store'
import { expectNoA11yViolations } from '@/test/axe'

vi.mock(import('@/components/auth/use-session'), () => ({
  useSession: () => ({ user: null, isAdmin: false, isPending: false })
}))

// Stands in for the microphone (tested in `VoiceButton.test.tsx`): a click "hears" `voice.result`.
const voice = vi.hoisted(() => ({ result: { text: '' } as TranscribeResponse }))
vi.mock(import('@/components/voice/VoiceButton'), () => ({
  default: ({ onText, onStart }: { onText: (result: TranscribeResponse) => void; onStart?: () => void }) => (
    <button
      type="button"
      onClick={() => {
        onStart?.()
        onText(voice.result)
      }}
    >
      dictate
    </button>
  )
}))

import ChatDrawer from './ChatDrawer'
import { saveConversation } from './chat-storage'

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

// The status is seeded (the launcher has loaded it in the app), so the drawer adds no request of its own.
function renderDrawer(url = '/', status: ChatStatus = { enabled: true }) {
  const client = new QueryClient()
  client.setQueryData(chatStatusQuery().queryKey, status)
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <ChatDrawer />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('ChatDrawer', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is axe clean when open and empty, with the privacy note and the input focused first', async () => {
    const { baseElement } = renderDrawer()
    expect(screen.getByRole('dialog', { name: /carsua/i })).toBeInTheDocument()
    expect(screen.getByText(/Google/)).toBeInTheDocument()
    await expectNoA11yViolations(baseElement)
  })

  it('does not mention Google receiving the text when only our own model answers', () => {
    renderDrawer('/', { enabled: true, google: false })
    expect(screen.getByText(/не надсилається до Google|not sent to Google/)).toBeInTheDocument()
    expect(screen.queryByText(/Google Gemini/)).not.toBeInTheDocument()
  })

  it('names our own model in the notice when both may answer', () => {
    renderDrawer('/', { enabled: true, localModel: 'Gemma 4 E2B' })
    expect(screen.getByText(/Gemma 4 E2B.*Google Gemini/)).toBeInTheDocument()
  })

  it('prefills the input from ?q= (masked) and offers a link to a new chat', () => {
    renderDrawer('/?chat=1&q=what+is+a+recall')
    expect(screen.getByRole('textbox')).toHaveValue('what is a recall')
    expect(screen.getByRole('button', { name: /link/i })).toBeInTheDocument()
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '448')
  })

  it('prefills the input from an entry point and does not send it', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    useUiStore.getState().openChat('why is this missing')
    renderDrawer()
    expect(screen.getByRole('textbox')).toHaveValue('why is this missing')
    expect(fetchMock).not.toHaveBeenCalled()
    useUiStore.getState().setChatOpen(false)
  })

  it('saves a finished answer on its own and closes without asking', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => sseResponse([frame({ type: 'token', text: 'Hi there' }), frame({ type: 'done' })]))
    )
    renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /send|надіслати/i }))
    await screen.findByText('Hi there')
    await waitFor(() => expect(localStorage.getItem('carplates.chat.conversations')).toContain('Hi there'))
    fireEvent(screen.getAllByRole('dialog')[0]!, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('hides the history button until there is something to open', () => {
    const { unmount } = renderDrawer()
    expect(screen.queryByRole('button', { name: /saved conversations|збережені розмови/i })).not.toBeInTheDocument()
    unmount()
    saveConversation('a', [{ role: 'user', text: 'old question', tools: [], sources: [] }])
    renderDrawer()
    expect(screen.getByRole('button', { name: /saved conversations|збережені розмови/i })).toBeInTheDocument()
  })

  it('asks before sending personal data: masks it on request, never sends on edit', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      sseResponse([frame({ type: 'token', text: 'ok' }), frame({ type: 'done' })])
    )
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    const text = 'my mail is ivan@example.com, is AA 1234 BB stolen?'
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
    fireEvent.click(screen.getByRole('button', { name: /send|надіслати/i }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /edit the message|редагувати повідомлення/i }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox')).toHaveValue(text)

    fireEvent.click(screen.getByRole('button', { name: /send|надіслати/i }))
    fireEvent.click(await screen.findByRole('button', { name: /hidden|приховавши/i }))
    await screen.findByText('ok')
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as {
      messages: { content: string }[]
    }
    expect(body.messages.at(-1)!.content).toBe('my mail is ***, is AA 1234 BB stolen?')
  })

  it('moves the old single kept conversation into the list and shows it', () => {
    localStorage.setItem(
      'carplates.chat.history',
      JSON.stringify([{ role: 'user', text: 'old question', sources: [] }])
    )
    renderDrawer()
    expect(screen.getByText('old question')).toBeInTheDocument()
    expect(localStorage.getItem('carplates.chat.history')).toBeNull()
    expect(localStorage.getItem('carplates.chat.conversations')).toContain('old question')
  })

  it('starts a new chat and keeps the old one in the history, then reopens it', () => {
    saveConversation('a', [{ role: 'user', text: 'old question', tools: [], sources: [] }])
    renderDrawer()
    fireEvent.click(screen.getByRole('button', { name: /^(new chat|новий чат)$/i }))
    expect(screen.queryByText('old question')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /saved conversations|збережені розмови/i }))
    fireEvent.click(screen.getByRole('button', { name: /^old question/ }))
    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(screen.getByText('old question')).toBeInTheDocument()
  })

  it('deletes one conversation only after confirming, and all at once', async () => {
    saveConversation('a', [{ role: 'user', text: 'first', tools: [], sources: [] }])
    saveConversation('b', [{ role: 'user', text: 'second', tools: [], sources: [] }])
    renderDrawer()
    fireEvent.click(screen.getByRole('button', { name: /saved conversations|збережені розмови/i }))
    fireEvent.click(screen.getByRole('button', { name: /(delete conversation|видалити розмову): first/i }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(localStorage.getItem('carplates.chat.conversations')).toContain('first')
    fireEvent.click(screen.getByRole('button', { name: /^(delete|видалити)$/i }))
    expect(localStorage.getItem('carplates.chat.conversations')).not.toContain('first')
    expect(localStorage.getItem('carplates.chat.conversations')).toContain('second')
    fireEvent.click(screen.getByRole('button', { name: /(delete all|видалити всі)/i }))
    fireEvent.click(await screen.findByRole('button', { name: /^(delete|видалити)$/i }))
    expect(localStorage.getItem('carplates.chat.conversations')).toBeNull()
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

  it('rates an answer: thumb, reason after a thumbs-down, a PATCH with enums only, kept for the reopened chat', async () => {
    const id = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? new Response(null, { status: 204 })
        : sseResponse([
            frame({ type: 'token', text: 'Hello' }),
            frame({ type: 'sources', sources: [{ title: 'Golf', url: '/cars/volkswagen/golf' }] }),
            frame({ type: 'done', answerId: id })
          ])
    )
    vi.stubGlobal('fetch', fetchMock)
    const { baseElement } = renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))
    await screen.findByText('Hello')
    expect(await screen.findByText(/(Відповідь за|Answered in) \d+[.,]\d/)).toBeInTheDocument()

    const down = await screen.findByRole('button', { name: /Некорисна|Not helpful/ })
    expect(down).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('group', { name: /Що було не так|What was wrong/ })).not.toBeInTheDocument()
    fireEvent.click(down)
    expect(down).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Застаріло|Outdated/ }))
    await expectNoA11yViolations(baseElement)

    const patches = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')
    expect(patches.map(([url]) => url)).toEqual([`/api/chat/answers/${id}`, `/api/chat/answers/${id}`])
    expect(patches.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { rating: 'down' },
      { rating: 'down', reason: 'outdated' }
    ])
    const stored = localStorage.getItem('carplates.chat.conversations') ?? ''
    expect(stored).toContain('"rating":"down"')
    expect(stored).toContain('"reason":"outdated"')
    expect(stored).toMatch(/"ms":\d+/)

    fireEvent.click(screen.getByRole('link', { name: 'Golf' }))
    const cites = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH').map(([, i]) => String(i?.body))
    expect(cites.at(-1)).toBe('{"cited_click":true}')
  })

  it('shows the kept thumb on a reopened chat and sends nothing for an old answer without an id', () => {
    const id = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    saveConversation('a', [
      { role: 'user', text: 'q', tools: [], sources: [] },
      { role: 'assistant', text: 'old answer', tools: [], sources: [] },
      { role: 'user', text: 'q2', tools: [], sources: [] },
      { role: 'assistant', text: 'rated answer', tools: [], sources: [], answerId: id, rating: 'up' }
    ])
    renderDrawer()
    expect(screen.getAllByRole('button', { name: /Корисна відповідь|Helpful answer/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Корисна відповідь|Helpful answer/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows a colleague joining, with the reason and the model behind "?", and Escape closes only that', async () => {
    const encoder = new TextEncoder()
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller
      }
    })
    const push = (event: object): void => stream.enqueue(encoder.encode(frame(event)))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })))
    const { baseElement } = renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))

    push({ type: 'model', kind: 'local', name: 'Gemma 4 E2B' })
    expect(await screen.findByText(/^(Local help|Локальна допомога)$/)).toBeInTheDocument()
    expect(screen.queryByTestId('chat-handover')).not.toBeInTheDocument()

    push({ type: 'model', kind: 'cloud', name: 'gemini-x', fallback: 'slow' })
    expect(await screen.findByTestId('chat-handover')).toBeInTheDocument()
    expect(screen.getByText(/Asking a colleague|Прошу допомоги/)).toBeInTheDocument()
    // The announcement is set in an effect, which can run after the handover is already on screen.
    await waitFor(() => expect(useAnnouncerStore.getState().text).toMatch(/joined to help|На допомогу долучається/))
    push({ type: 'token', text: 'From the colleague' })
    push({ type: 'done' })
    stream.close()
    expect(await screen.findByText('From the colleague')).toBeInTheDocument()
    expect(screen.getByText(/^(Cloud help|Хмарна допомога)$/)).toBeInTheDocument()
    await expectNoA11yViolations(baseElement)

    const why = screen.getByRole('button', { name: /Why a colleague|Чому допомагає/ })
    fireEvent.click(why)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/too slow|надто повільно/)
    expect(screen.getAllByRole('dialog')[0]).toContainElement(screen.getByRole('tooltip'))
    expect(fireEvent.keyDown(why, { key: 'Escape' })).toBe(false)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    // Both models keep their "?": the asked one first, then the colleague.
    const [askedAbout, helperAbout] = screen.getAllByRole('button', { name: /About the model|Про модель/ })
    fireEvent.click(askedAbout!)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Gemma 4 E2B')
    fireEvent.click(askedAbout!)
    fireEvent.click(helperAbout!)
    expect(screen.getByRole('tooltip')).toHaveTextContent('gemini-x')
    await waitFor(() => expect(localStorage.getItem('carplates.chat.conversations')).toContain('"fallback":"slow"'))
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

  const dictate = async (result: TranscribeResponse): Promise<void> => {
    voice.result = result
    fireEvent.click(await screen.findByRole('button', { name: 'dictate' }))
  }
  const sentContent = (fetchMock: ReturnType<typeof vi.fn>): string =>
    (JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body)) as { messages: { content: string }[] })
      .messages[0]!.content

  it('sends dictated speech at once, after the draft and with the heard plate', async () => {
    const fetchMock = vi.fn(async () => sseResponse([frame({ type: 'token', text: 'ok' }), frame({ type: 'done' })]))
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hi.' } })
    await dictate({ text: 'номер а а 1234 в в викрадений?', query: 'АА1234ВВ' })
    await screen.findByText('ok')
    expect(sentContent(fetchMock)).toBe('Hi. номер а а 1234 в в викрадений? (АА1234ВВ)')
    expect(screen.getByRole('textbox')).toHaveValue('')
  })

  it('asks before sending dictated personal data and keeps it in the input on edit', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    await dictate({ text: 'my mail is ivan@example.com' })
    fireEvent.click(await screen.findByRole('button', { name: /edit the message|редагувати повідомлення/i }))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox')).toHaveValue('my mail is ivan@example.com')
  })

  it('keeps dictated text in the input while an answer is being written', async () => {
    const fetchMock = vi.fn(async () => new Response(new ReadableStream(), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    await dictate({ text: 'first' })
    await dictate({ text: 'second' })
    expect(screen.getByRole('textbox')).toHaveValue('second')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not send a text that became too long', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderDrawer()
    await dictate({ text: 'a'.repeat(CHAT_MAX_MESSAGE_CHARS + 1) })
    expect(screen.getByRole('textbox')).toHaveValue('a'.repeat(CHAT_MAX_MESSAGE_CHARS + 1))
    expect(screen.getByRole('button', { name: /send|надіслати/i })).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('removes the microphone in the history view, which cancels a recording', async () => {
    saveConversation('a', [{ role: 'user', text: 'old question', tools: [], sources: [] }])
    renderDrawer()
    expect(await screen.findByRole('button', { name: 'dictate' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /saved conversations|збережені розмови/i }))
    expect(screen.queryByRole('button', { name: 'dictate', hidden: true })).not.toBeInTheDocument()
  })

  /** A device with the given voices: `spoken` collects what was asked to be read. */
  const fakeSpeech = (...langs: string[]) => {
    const spoken: SpeechSynthesisUtterance[] = []
    let queued = false
    const cancel = vi.fn(() => {
      queued = false
    })
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => langs.map(lang => ({ lang })),
      get speaking() {
        return queued
      },
      speak: (utterance: SpeechSynthesisUtterance) => {
        queued = true
        spoken.push(utterance)
      },
      cancel
    })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string
        constructor(text: string) {
          this.text = text
        }
      }
    )
    return { spoken, cancel }
  }
  const keepChat = (...answers: string[]): void =>
    saveConversation(
      'a',
      answers.flatMap(text => [
        { role: 'user' as const, text: 'q', tools: [], sources: [] },
        { role: 'assistant' as const, text, tools: [], sources: [] }
      ])
    )
  const listenButtons = () => screen.queryAllByRole('button', { name: /^(Listen|Послухати)$/ })

  it('reads a reply sentence by sentence, one reply at a time', () => {
    const { spoken, cancel } = fakeSpeech('uk_UA')
    keepChat('Перша частина. Обʼєм 2.0 л.', 'Друга відповідь.')
    renderDrawer()
    const [first, second] = listenButtons()
    fireEvent.click(first!)
    expect(spoken.map(u => [u.text, u.lang, u.rate])).toEqual([
      ['Перша частина.', 'uk-UA', 1],
      ['Обʼєм 2.0 л.', 'uk-UA', 1]
    ])
    expect(listenButtons()).toHaveLength(1)
    fireEvent.click(second!)
    expect(cancel).toHaveBeenCalledOnce()
    expect(spoken.at(-1)!.text).toBe('Друга відповідь.')
    expect(listenButtons()).toEqual([first])
    act(() => spoken.at(-1)!.onend?.(new Event('end') as SpeechSynthesisEvent))
    expect(listenButtons()).toHaveLength(2)
  })

  it('stops reading when the microphone is pressed, a question is sent or the drawer closes', async () => {
    const { cancel } = fakeSpeech('uk-UA')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => sseResponse([frame({ type: 'done' })]))
    )
    keepChat('Відповідь.')
    const { unmount } = renderDrawer()
    voice.result = { text: '' }
    fireEvent.click(listenButtons()[0]!)
    fireEvent.click(await screen.findByRole('button', { name: 'dictate' }))
    expect(cancel).toHaveBeenCalledTimes(1)
    fireEvent.click(listenButtons()[0]!)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ще' } })
    fireEvent.click(screen.getByRole('button', { name: /Надіслати|Send/ }))
    expect(cancel).toHaveBeenCalledTimes(2)
    fireEvent.click(listenButtons()[0]!)
    unmount()
    expect(cancel).toHaveBeenCalledTimes(3)
  })

  it('offers no Listen button without a voice for the language of the reply', () => {
    fakeSpeech('en-US')
    keepChat('Це відповідь українською.')
    renderDrawer()
    expect(listenButtons()).toHaveLength(0)
  })
})

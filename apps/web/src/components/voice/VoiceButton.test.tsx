import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TranscribeResponse } from '@carplates/shared'

import i18n, { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

const api = vi.hoisted(() => ({ getSpeechStatus: vi.fn(), transcribeSpeech: vi.fn() }))
vi.mock(import('@/lib/api'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  ...api
}))

import VoiceButton from '@/components/voice/VoiceButton'
import { ApiError } from '@/lib/api'
import { useAnnouncerStore } from '@/store/announcer-store'

/** What the fake analyser hears and how long the fake recording decodes to. */
const mic = { level: 0, seconds: 2 }
const trackStop = vi.fn()
const getUserMedia = vi.fn()

class FakeRecorder {
  state: 'inactive' | 'recording' = 'inactive'
  mimeType = 'audio/mp4'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null
  start(): void {
    this.state = 'recording'
  }
  stop(): void {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['sound']) })
    this.onstop?.()
  }
}

const node = { connect: () => {}, disconnect: () => {}, start: () => {} }

class FakeAudioContext {
  resume = async (): Promise<void> => {}
  close = async (): Promise<void> => {}
  createMediaStreamSource = () => ({ ...node })
  createAnalyser = () => ({
    fftSize: 32,
    getFloatTimeDomainData: (out: Float32Array) => out.fill(mic.level)
  })
  decodeAudioData = async () => ({ duration: mic.seconds })
}

class FakeOfflineContext {
  destination = {}
  constructor(
    _channels: number,
    private readonly length: number
  ) {}
  createBufferSource = () => ({ ...node, buffer: null })
  startRendering = async () => ({ getChannelData: () => new Float32Array(this.length) })
}

function renderButton(): { onText: ReturnType<typeof vi.fn>; container: HTMLElement; unmount: () => void } {
  const onText = vi.fn<(result: TranscribeResponse) => void>()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <VoiceButton onText={onText} />
    </QueryClientProvider>
  )
  return { onText, container: view.container, unmount: view.unmount }
}

const micButton = (): Promise<HTMLElement> => screen.findByRole('button', { name: i18n.t('voice.label') })
const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const announced = (): string => useAnnouncerStore.getState().text

async function startRecording(): Promise<HTMLElement> {
  const button = await micButton()
  fireEvent.click(button)
  await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'))
  return button
}

describe('VoiceButton', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mic.level = 0
    mic.seconds = 2
    trackStop.mockReset()
    getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: trackStop }] })
    api.getSpeechStatus.mockReset().mockResolvedValue({ enabled: true })
    api.transcribeSpeech.mockReset().mockResolvedValue({ text: 'aa 1234 bb', query: 'AA1234BB' })
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('OfflineAudioContext', FakeOfflineContext)
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  })

  afterEach(() => {
    cleanup()
    onlineManager.setOnline(true)
    vi.unstubAllGlobals()
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('is hidden while the API reports speech as off', async () => {
    api.getSpeechStatus.mockResolvedValue({ enabled: false })
    renderButton()
    await wait(100)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('is hidden, without asking the API, when offline or unsupported', async () => {
    onlineManager.setOnline(false)
    renderButton()
    await wait(100)
    cleanup()
    onlineManager.setOnline(true)
    vi.stubGlobal('MediaRecorder', undefined)
    renderButton()
    await wait(100)
    expect(screen.queryByRole('button')).toBeNull()
    expect(api.getSpeechStatus).not.toHaveBeenCalled()
  })

  it('records, sends a 16 kHz mono WAV in the UI language and hands over the result', async () => {
    const { onText, container } = renderButton()
    await expectNoA11yViolations(container)
    const button = await startRecording()
    expect(announced()).toContain(i18n.t('voice.recording'))
    await wait(1100)
    expect(screen.getByText(i18n.t('voice.seconds', { count: 1 }))).toBeTruthy()
    await expectNoA11yViolations(container)

    fireEvent.click(button)
    await vi.waitFor(() => expect(onText).toHaveBeenCalledWith({ text: 'aa 1234 bb', query: 'AA1234BB' }))
    expect(trackStop).toHaveBeenCalled()
    const [wav, lang] = api.transcribeSpeech.mock.calls[0] as [Blob, string]
    expect(lang).toBe(i18n.language)
    expect(wav.type).toBe('audio/wav')
    expect(wav.size).toBe(44 + 2 * 16_000 * 2)
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('stops by itself after a pause that follows speech', async () => {
    const { onText } = renderButton()
    await startRecording()
    mic.level = 0.3
    await wait(3000)
    expect(api.transcribeSpeech).not.toHaveBeenCalled()
    mic.level = 0
    await wait(2200)
    await vi.waitFor(() => expect(onText).toHaveBeenCalled())
  })

  it('keeps waiting through silence before speech and stops at 30 s', async () => {
    renderButton()
    await startRecording()
    await wait(25_000)
    expect(api.transcribeSpeech).not.toHaveBeenCalled()
    await wait(5200)
    await vi.waitFor(() => expect(api.transcribeSpeech).toHaveBeenCalled())
    expect(trackStop).toHaveBeenCalled()
  })

  it('cancels a recording: the microphone is released and nothing is sent', async () => {
    const { onText, container } = renderButton()
    await startRecording()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('voice.cancel') }))
    await wait(100)
    expect(trackStop).toHaveBeenCalled()
    expect(api.transcribeSpeech).not.toHaveBeenCalled()
    expect(onText).not.toHaveBeenCalled()
    expect(announced()).toContain(i18n.t('voice.cancelled'))
    await expectNoA11yViolations(container)
  })

  it('releases a microphone granted after the request was cancelled', async () => {
    let grant: (stream: unknown) => void = () => {}
    getUserMedia.mockReturnValue(new Promise(resolve => (grant = resolve)))
    const { container } = renderButton()
    const button = await micButton()
    expect(container.querySelector('[data-spinner]')).toBeNull()
    fireEvent.click(button)
    // The ring shows from the click on, while the recorder is still being loaded.
    expect(button.querySelector('[data-spinner]')).not.toBeNull()
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    expect(screen.getByText(i18n.t('voice.asking'))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('voice.cancel') }))
    grant({ getTracks: () => [{ stop: trackStop }] })
    await wait(100)
    expect(trackStop).toHaveBeenCalled()
    expect(api.transcribeSpeech).not.toHaveBeenCalled()
  })

  it('releases the microphone when it unmounts mid-recording', async () => {
    const { unmount } = renderButton()
    await startRecording()
    unmount()
    await wait(100)
    expect(trackStop).toHaveBeenCalled()
    expect(api.transcribeSpeech).not.toHaveBeenCalled()
  })

  it('drops the request and ignores its answer when cancelled while recognising', async () => {
    let answer: (result: TranscribeResponse) => void = () => {}
    api.transcribeSpeech.mockReturnValue(new Promise(resolve => (answer = resolve)))
    const { onText } = renderButton()
    fireEvent.click(await startRecording())
    await vi.waitFor(() => expect(api.transcribeSpeech).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: i18n.t('voice.cancel') }))
    answer({ text: 'late' })
    await wait(100)
    expect((api.transcribeSpeech.mock.calls[0]?.[2] as AbortSignal).aborted).toBe(true)
    expect(onText).not.toHaveBeenCalled()
  })

  it.each([
    ['denied', () => getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'))],
    ['noMic', () => getUserMedia.mockRejectedValue(new DOMException('no', 'NotFoundError'))],
    ['nothingHeard', () => api.transcribeSpeech.mockResolvedValue({ text: '' })],
    ['nothingHeard', () => (mic.seconds = 0.1)],
    ['busy', () => api.transcribeSpeech.mockRejectedValue(new ApiError(503, 'busy'))],
    ['tooMany', () => api.transcribeSpeech.mockRejectedValue(new ApiError(429, 'slow down'))],
    ['failed', () => api.transcribeSpeech.mockRejectedValue(new ApiError(502, 'upstream'))]
  ])('says and shows the %s message', async (kind, arrange) => {
    arrange()
    const { onText, container } = renderButton()
    const button = await micButton()
    fireEvent.click(button)
    // The permission errors never reach recording; the others do and are then finished by hand.
    if (!kind.startsWith('denied') && !kind.startsWith('noMic')) {
      await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'))
      fireEvent.click(button)
    }
    const message = i18n.t(`voice.error.${kind}`)
    expect(await screen.findByText(message)).toBeTruthy()
    expect(announced()).toContain(message)
    expect(onText).not.toHaveBeenCalled()
    await expectNoA11yViolations(container)
    await wait(6100)
    expect(screen.queryByText(message)).toBeNull()
  })
})

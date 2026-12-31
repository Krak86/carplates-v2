import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { findVoice, splitSentences } from '@/lib/speech'
import type { Speech } from '@/lib/speech'

/** Without an `onstart` in this time the engine swallowed the request (Android PWA, no voice installed): reset the button. */
const START_TIMEOUT_MS = 2000

const isSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window

const listVoices = (): SpeechSynthesisVoice[] => (isSupported() ? (window.speechSynthesis.getVoices?.() ?? []) : [])

function subscribeVoices(onChange: () => void): () => void {
  if (!isSupported()) return () => {}
  const synth = window.speechSynthesis
  synth.addEventListener?.('voiceschanged', onChange)
  return () => synth.removeEventListener?.('voiceschanged', onChange)
}

// A string, not the array: `getVoices()` returns a new one on every call.
const voiceLangs = (): string =>
  listVoices()
    .map(v => v.lang)
    .join()

/** Whether the device has a voice for `lang`; re-renders when the voice list arrives (it often loads late). */
export function useHasVoice(lang: string): boolean {
  const langs = useSyncExternalStore(subscribeVoices, voiceLangs)
  return !!findVoice(
    langs.split(',').map(l => ({ lang: l })),
    lang
  )
}

type Options = {
  /** Which text is being read, so a list of buttons can mark its own one. */
  key?: string
  rate?: number
}

type Result = {
  supported: boolean
  /** `key` of the text being read; null while silent. */
  speakingKey: string | null
  /** Reads `speech`, or stops when `key` is the text already being read. */
  toggle: (speech: Speech, options?: Options) => void
  stop: () => void
}

/** Browser speech synthesis on demand, one text at a time, cancelled on unmount. */
export function useSpeechActions(): Result {
  const supported = isSupported()
  const [speakingKey, setSpeakingKey] = useState<string | null>(null)
  // Chrome / Android garbage-collect an utterance nobody references, which silently drops `onend` and sometimes the audio.
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([])
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Events of a cancelled reading arrive late and must not reset the next one.
  const runRef = useRef(0)
  // The engine while this instance is reading, else null.
  const activeRef = useRef<SpeechSynthesis | null>(null)

  useEffect(
    () => (): void => {
      if (timerRef.current) clearTimeout(timerRef.current)
      activeRef.current?.cancel()
    },
    []
  )

  function clearTimer(): void {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
  }

  function finish(): void {
    clearTimer()
    runRef.current += 1
    activeRef.current = null
    setSpeakingKey(null)
  }

  function stop(): void {
    const synth = activeRef.current
    if (!synth) return
    finish()
    synth.cancel()
  }

  function toggle(speech: Speech, { key = '', rate = 1 }: Options = {}): void {
    if (!supported) return
    const synth = window.speechSynthesis
    if (activeRef.current && speakingKey === key) return stop()
    finish()
    // A cancel() straight before speak() makes Android Chrome drop the new utterance: cancel only when something is queued.
    if (synth.speaking || synth.pending) synth.cancel()
    // No voice installed for the language (common for Ukrainian on desktop): the engine fails at once, so read the fallback.
    const voices = listVoices()
    const own = findVoice(voices, speech.lang)
    const target = !own && voices.length > 0 && speech.fallback ? speech.fallback : speech
    const voice = target === speech ? own : findVoice(voices, target.lang)
    const run = runRef.current
    const utterances = splitSentences(target.text).map(text => {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = target.lang
      if (voice) utterance.voice = voice
      utterance.rate = rate
      return utterance
    })
    const last = utterances.at(-1)
    if (!last) return
    for (const utterance of utterances) {
      utterance.onstart = (): void => {
        if (run === runRef.current) clearTimer()
      }
      utterance.onend = (): void => {
        if (run === runRef.current && utterance === last) finish()
      }
      utterance.onerror = (): void => {
        if (run !== runRef.current) return
        finish()
        synth.cancel()
      }
    }
    utterancesRef.current = utterances
    activeRef.current = synth
    setSpeakingKey(key)
    // An engine stuck in the paused state (seen in installed PWAs) never starts a new utterance.
    if (synth.paused) synth.resume()
    for (const utterance of utterances) synth.speak(utterance)
    timerRef.current = setTimeout(() => {
      if (!synth.speaking) finish()
    }, START_TIMEOUT_MS)
  }

  return { supported, speakingKey, toggle, stop }
}

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TranscribeResponse } from '@carplates/shared'

import { speechLangOf, voiceErrorOf } from '@/components/voice/helpers'
import type { VoiceError, VoicePhase } from '@/components/voice/types'
import { transcribeSpeech } from '@/lib/api'
import { announce } from '@/store/announcer-store'

const ERROR_SHOWN_MS = 6000

type Run = { cancel: AbortController; stop: AbortController }

type Result = {
  phase: VoicePhase
  error: VoiceError | null
  /** Length of the running recording. */
  seconds: number
  /** Starts a recording, or finishes the running one. */
  toggle: () => void
  cancel: () => void
}

export function useVoiceInputActions(onText: (result: TranscribeResponse) => void, onStart?: () => void): Result {
  const { t, i18n } = useTranslation()
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [error, setError] = useState<VoiceError | null>(null)
  const [seconds, setSeconds] = useState(0)
  const run = useRef<Run | null>(null)
  // The answer arrives seconds after the click: call whatever the caller renders by then, not the click's closure.
  const onTextRef = useRef(onText)
  useEffect(() => {
    onTextRef.current = onText
  })

  // Unmounting (a closed drawer, a lost connection) releases the microphone and drops the request.
  useEffect(() => () => run.current?.cancel.abort(), [])

  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(timer)
  }, [phase])

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), ERROR_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [error])

  const fail = (kind: VoiceError): void => {
    setPhase('idle')
    setError(kind)
    announce(t(`voice.error.${kind}`))
  }

  const start = async (): Promise<void> => {
    onStart?.()
    const current: Run = { cancel: new AbortController(), stop: new AbortController() }
    run.current = current
    const { signal } = current.cancel
    setError(null)
    setSeconds(0)
    setPhase('asking')
    try {
      const { recordClip } = await import('@/lib/voice-recorder')
      if (signal.aborted) return
      const wav = await recordClip({
        signal,
        stop: current.stop.signal,
        onStart: () => {
          setPhase('recording')
          announce(t('voice.recording'))
        }
      })
      if (!wav) return fail('nothingHeard')
      setPhase('recognising')
      announce(t('voice.recognising'))
      const result = await transcribeSpeech(wav, speechLangOf(i18n.language), signal)
      if (signal.aborted) return
      if (!result.text.trim()) return fail('nothingHeard')
      setPhase('idle')
      announce(t('voice.done'))
      onTextRef.current(result)
    } catch (err) {
      if (!signal.aborted) fail(voiceErrorOf(err))
    }
  }

  const toggle = (): void => {
    if (phase === 'idle') void start()
    else if (phase === 'recording') run.current?.stop.abort()
  }

  const cancel = (): void => {
    run.current?.cancel.abort()
    setPhase('idle')
    announce(t('voice.cancelled'))
  }

  return { phase, error, seconds, toggle, cancel }
}

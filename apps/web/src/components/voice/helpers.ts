import { speechLangSchema, type SpeechLang } from '@carplates/shared'

import type { VoiceError } from '@/components/voice/types'
import { ApiError, isRateLimited } from '@/lib/api'

export const isVoiceSupported = (): boolean =>
  !!navigator.mediaDevices?.getUserMedia &&
  typeof MediaRecorder !== 'undefined' &&
  typeof AudioContext !== 'undefined' &&
  typeof OfflineAudioContext !== 'undefined'

/** One recognition request is one language: the UI's. */
export const speechLangOf = (uiLanguage: string): SpeechLang => speechLangSchema.catch('ua').parse(uiLanguage)

/** `getUserMedia` rejects with named `DOMException`s; the API answers 429 over the limit and 503 when busy or off. */
export function voiceErrorOf(err: unknown): VoiceError {
  if (isRateLimited(err)) return 'tooMany'
  if (err instanceof ApiError) return err.status === 503 ? 'busy' : 'failed'
  const name = err instanceof Error || err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'noMic'
  return 'failed'
}

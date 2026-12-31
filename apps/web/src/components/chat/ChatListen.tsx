import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useHasVoice } from '@/hooks/use-speech-actions'
import { replySpeech } from '@/lib/speech'
import type { Speech } from '@/lib/speech'
import { useUiStore } from '@/store/ui-store'

type Props = {
  text: string
  /** This reply is being read: the button stops it. */
  speaking: boolean
  onListen: (speech: Speech) => void
}

/** Listen / Stop under a reply, read by the browser's voice. Renders nothing when the device has no voice for its language. */
export default function ChatListen({ text, speaking, onListen }: Props): ReactNode {
  const { t } = useTranslation()
  const speech = replySpeech(
    text,
    useUiStore(s => s.lang)
  )
  if (!useHasVoice(speech.lang)) return null

  return (
    <button
      type="button"
      onClick={() => onListen(speech)}
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-primary)]/15"
    >
      <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
        {speaking ? <path d="M7 6h4v12H7zM13 6h4v12h-4z" /> : <path d="M8 5v14l11-7z" />}
      </svg>
      {t(speaking ? 'chat.listenStop' : 'chat.listen')}
    </button>
  )
}

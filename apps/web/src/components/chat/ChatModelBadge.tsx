import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import InfoPopover from '@/components/InfoPopover'

import type { ChatTurnModel } from './types'

type Props = {
  model: ChatTurnModel
  /** Adds the `?` with the model name and where it runs. */
  details?: boolean
  /** This model was asked, a colleague wrote the answer. */
  asked?: boolean
}

/** The **Local help** / **Cloud help** chip on an answer. */
export default function ChatModelBadge({ model, details = false, asked = false }: Props): ReactNode {
  const { t } = useTranslation()
  const kind = t(`chat.model.${model.kind}`)
  // A local model that took over because Gemini failed: the question did reach Google.
  const where = model.kind === 'local' && model.fallback === 'unavailable' ? 'localAfterCloud' : model.kind
  const runsKey = asked && model.kind === 'local' ? 'chat.model.runs.local' : `chat.model.where.${where}`
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 font-medium text-[var(--color-fg)]">
        {kind}
      </span>
      {details && (
        <InfoPopover
          label={t('chat.model.about', { kind })}
          title={t(asked ? 'chat.model.titleAsked' : 'chat.model.title')}
        >
          <p className="font-medium">{model.name}</p>
          <p>{t(runsKey)}</p>
        </InfoPopover>
      )}
    </span>
  )
}

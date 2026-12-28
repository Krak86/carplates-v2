import type { PersonalDataKind } from '@carplates/shared'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'

type Props = {
  kinds: readonly PersonalDataKind[]
  /** The question stays on our server, so Google is not mentioned. */
  localOnly: boolean
  onSendMasked: () => void
  onSendAsIs: () => void
  onEdit: () => void
}

/** Asked before a message that looks like it holds personal data is sent: send it masked, as typed, or edit it. */
export default function ChatPersonalDataDialog({
  kinds,
  localOnly,
  onSendMasked,
  onSendAsIs,
  onEdit
}: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <Modal alert labelledBy="chat-pii-title" describedBy="chat-pii-body" onClose={onEdit}>
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <h2 id="chat-pii-title" className="mb-3 text-lg font-semibold">
          {t('chat.pii.title')}
        </h2>
        <div id="chat-pii-body" className="flex flex-col gap-2 text-sm">
          <p>{t(localOnly ? 'chat.pii.bodyLocal' : 'chat.pii.body')}</p>
          <ul className="list-disc pl-5">
            {kinds.map(kind => (
              <li key={kind}>{t(`chat.pii.kind.${kind}`)}</li>
            ))}
          </ul>
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            data-autofocus
            onClick={onSendMasked}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-fg)]"
          >
            {t('chat.pii.sendMasked')}
          </button>
          <button
            type="button"
            data-modal-close
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)]"
          >
            {t('chat.pii.edit')}
          </button>
          <button
            type="button"
            onClick={onSendAsIs}
            className="px-4 py-1.5 text-xs text-[var(--color-muted)] underline"
          >
            {t('chat.pii.sendAsIs')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

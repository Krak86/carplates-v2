import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import ShareIcon from '@/components/ShareIcon'
import { useCopyFeedback } from '@/components/use-copy-feedback'

import { EXPORT_KINDS } from './export'
import { BUTTON_CLASS } from './form-classes'
import type { CardPhoto, RenderInput } from './render'
import { shareUrl } from './share'
import { useExportActions } from './use-export-actions'

type Props = {
  input: RenderInput
  photo: CardPhoto
  /** Id of the bundled avatar in use (null for an upload, which never goes into the link). */
  avatar: string | null
}

export default function FunCardExport({ input, photo, avatar }: Props): ReactNode {
  const { t } = useTranslation()
  const { busy, failed, run } = useExportActions(input, photo)
  const { copied, copy } = useCopyFeedback()

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        {EXPORT_KINDS.map(kind => (
          <button
            key={kind}
            type="button"
            disabled={busy !== null}
            aria-busy={busy === kind}
            onClick={() => void run(kind)}
            className={BUTTON_CLASS}
          >
            {busy === kind ? t('funCards.export.busy') : t(`funCards.export.${kind}`)}
          </button>
        ))}
        <button
          type="button"
          onClick={() =>
            copy(shareUrl(window.location.origin, input.doc, { style: input.style, fields: input.fields, avatar }))
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-[var(--color-primary-fg)] transition-opacity hover:opacity-90"
        >
          <span aria-hidden>{copied ? '✅' : <ShareIcon className="size-4" />}</span>
          <span aria-live="polite">{copied ? t('funCards.share.copied') : t('funCards.share.button')}</span>
        </button>
      </div>
      <p className="text-center text-xs text-[var(--color-muted)]" role={failed ? 'alert' : undefined}>
        {failed ? t('funCards.export.error') : t('funCards.export.hint')}
        {!failed && ' '}
        {!failed && t('funCards.share.hint')}
      </p>
    </div>
  )
}

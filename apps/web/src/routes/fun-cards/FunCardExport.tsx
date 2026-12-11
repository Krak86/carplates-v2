import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { EXPORT_KINDS } from './export'
import { BUTTON_CLASS } from './form-classes'
import type { CardPhoto, RenderInput } from './render'
import { useExportActions } from './use-export-actions'

type Props = {
  input: RenderInput
  photo: CardPhoto
}

export default function FunCardExport({ input, photo }: Props): ReactNode {
  const { t } = useTranslation()
  const { busy, failed, run } = useExportActions(input, photo)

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
      </div>
      <p className="text-center text-xs text-[var(--color-muted)]" role={failed ? 'alert' : undefined}>
        {failed ? t('funCards.export.error') : t('funCards.export.hint')}
      </p>
    </div>
  )
}

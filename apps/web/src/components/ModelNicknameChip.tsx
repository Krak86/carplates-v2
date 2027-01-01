import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { modelNickname } from '@carplates/shared'

type Props = {
  brand: string | null | undefined
  model: string | null | undefined
}

/**
 * «Еталон» beside a bus the registry names only by a code (`БАЗ А079.14`). Renders nothing for any other vehicle, and
 * when the name only repeats the brand (an ЕТАЛОН card).
 */
export default function ModelNicknameChip({ brand, model }: Props): ReactNode {
  const { t } = useTranslation()
  const name = modelNickname(brand, model)
  if (!name || brand?.trim().toUpperCase().split(/\s+/)[0] === name.toUpperCase()) return null

  return (
    <span
      title={t('nickname.hint')}
      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/20 px-2 py-0.5 text-xs text-[var(--color-fg)]"
    >
      «{name}»
    </span>
  )
}

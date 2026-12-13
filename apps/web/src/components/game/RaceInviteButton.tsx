import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCopyFeedback } from '@/components/use-copy-feedback'

/** Query flag of the invite link: opening `/race?vs=1` goes straight to the versus lobby. */
export const INVITE_PARAM = 'vs'

/** Copies (or shares, on phones) the link that drops a friend into the lobby, where the sender is waiting. */
export default function RaceInviteButton(): ReactNode {
  const { t } = useTranslation()
  const { copied, copy } = useCopyFeedback()

  const handleInvite = (): void => {
    const url = `${window.location.origin}/race?${INVITE_PARAM}=1`
    if (typeof navigator.share === 'function') {
      navigator.share({ title: t('raceVs.inviteShareTitle'), url }).catch(() => undefined)
      return
    }
    copy(url)
  }

  return (
    <button
      type="button"
      onClick={handleInvite}
      title={t('raceVs.inviteHint')}
      className="cursor-pointer self-start rounded-full border border-[var(--color-border)] px-3 py-0.5 text-sm hover:border-[var(--color-primary)]"
    >
      <span aria-hidden>{copied ? '✅' : '🔗'}</span> {copied ? t('share.copied') : t('raceVs.invite')}
    </button>
  )
}

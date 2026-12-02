import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { announce } from '@/store/announcer-store'

type Props = {
  /** The searched value, '' on the idle page. */
  raw: string
  /** The result's title ("AA1234BB - FORD FOCUS (2011)") once data is there, else null. */
  found: string | null
  notFound: boolean
  failed: boolean
  offlineMiss: boolean
  pending: boolean
}

/**
 * Search state for the shared live region (`LiveAnnouncer`): searching, found, not found, failed, not saved offline.
 * The message is derived during render; it is announced only when it changes, so a re-render never repeats it.
 */
export function useSearchAnnouncement({ raw, found, notFound, failed, offlineMiss, pending }: Props): void {
  const { t } = useTranslation()
  let message: string | null = null
  if (raw) {
    if (found) message = t('a11y.found', { value: found })
    else if (offlineMiss) message = t('offline.notSaved', { value: raw })
    else if (notFound) message = t('result.noResults', { value: raw })
    else if (failed) message = t('result.error')
    else if (pending) message = t('a11y.searching', { value: raw })
  }

  useEffect(() => {
    if (message) announce(message)
  }, [message])
}

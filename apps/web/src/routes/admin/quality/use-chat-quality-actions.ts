import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { DEFAULT_QUALITY_DAYS } from '@carplates/shared'

import { adminChatQualityQuery } from '@/lib/queries'
import { applyParams } from '@/routes/admin/logs/helpers'
import { parseDays } from './helpers'

/** The day window lives in the URL (`qdays`, omitted at the default), the numbers come from one admin query. */
export function useChatQualityActions() {
  const [searchParams, setSearchParams] = useSearchParams()
  const days = parseDays(searchParams)
  const quality = useQuery(adminChatQualityQuery(days))

  return {
    days,
    quality,
    setDays: (next: number): void =>
      setSearchParams(
        current => applyParams(current, { qdays: next === DEFAULT_QUALITY_DAYS ? undefined : String(next) }),
        {
          replace: true
        }
      )
  }
}

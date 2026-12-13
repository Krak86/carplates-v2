import { useTranslation } from 'react-i18next'

import { holdingPeriod } from '@/components/ownership/helpers'
import { toIntlLocale } from '@/lib/intl'

/** Formats a number of days as "14 mo" / "3.2 yr" in the page language. */
export function useHoldingText(): (days: number) => string {
  const { t, i18n } = useTranslation()
  const number = new Intl.NumberFormat(toIntlLocale(i18n.language), { maximumFractionDigits: 1 })
  return days => {
    const p = holdingPeriod(days)
    return t(p.unit === 'months' ? 'ownership.period.months' : 'ownership.period.years', {
      value: number.format(p.value)
    })
  }
}

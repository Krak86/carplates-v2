import { useTranslation } from 'react-i18next'

import type { RacerNameLang } from '@/lib/racer/names'

/** The language racer nicknames are shown in: the UI language when the list has it, else Ukrainian. */
export function useRacerLang(): RacerNameLang {
  const { i18n } = useTranslation()
  return i18n.language === 'ru' || i18n.language === 'en' ? i18n.language : 'ua'
}

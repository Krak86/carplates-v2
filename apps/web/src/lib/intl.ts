import type { Lang } from '@/i18n'

const INTL_LOCALE: Record<Lang, string> = { ua: 'uk-UA', ru: 'ru-RU', en: 'en-US' }

export function toIntlLocale(lang: string): string {
  return INTL_LOCALE[lang as Lang] ?? lang
}

const HTML_LANG: Record<Lang, string> = { ua: 'uk', ru: 'ru', en: 'en' }

/** BCP 47 value for a `lang` attribute from an app language code (`ua` is `uk`); undefined when unknown. */
export function htmlLang(lang: string | null | undefined): string | undefined {
  if (!lang) return undefined
  return HTML_LANG[lang as Lang] ?? lang
}

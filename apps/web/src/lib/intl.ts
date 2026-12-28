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

/**
 * `lang` for a text whose language the source does not say (owner-post titles): `uk` when it has a letter only Ukrainian uses
 * (і ї є ґ), `ru` for one only Russian uses (ы э ъ ё), `en` for Latin-only text, else undefined (a screen reader keeps the page voice).
 */
export function guessTextLang(text: string): string | undefined {
  if (/[іїєґІЇЄҐ]/.test(text)) return 'uk'
  if (/[ыэъёЫЭЪЁ]/.test(text)) return 'ru'
  if (/[a-z]{3}/i.test(text) && !/[\u0400-\u04FF]/.test(text)) return 'en'
  return undefined
}

/** Milliseconds as seconds with one decimal in the app language's notation ("3,2"); never "0,0". */
export function formatSeconds(ms: number, lang: string): string {
  return new Intl.NumberFormat(toIntlLocale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    Math.max(ms, 100) / 1000
  )
}

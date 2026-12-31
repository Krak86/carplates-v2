import { guessTextLang, htmlLang } from '@/lib/intl'

export type Speech = { text: string; lang: string; fallback?: Speech }

/** Chrome can cut off a long utterance (about 15 s of audio), so text is read in pieces no longer than this. */
const MAX_PIECE_CHARS = 200

const REPLY_LANG: Record<string, string> = { uk: 'uk-UA', ru: 'ru-RU', en: 'en-US' }

const normLang = (lang: string): string => lang.replace('_', '-').toLowerCase()

/** A voice for `lang` (`uk-UA`): exact tag first, then the same primary language. */
export function findVoice<T extends { lang: string }>(voices: readonly T[], lang: string): T | undefined {
  const wanted = normLang(lang)
  const primary = wanted.split('-')[0]
  return voices.find(v => normLang(v.lang) === wanted) ?? voices.find(v => normLang(v.lang).split('-')[0] === primary)
}

/** Sentences of `text`; a very long one is cut at a space. A dot inside a number or a domain does not split. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+|\n+/)
    .flatMap(sentence => {
      const pieces: string[] = []
      let rest = sentence.trim()
      while (rest.length > MAX_PIECE_CHARS) {
        const space = rest.lastIndexOf(' ', MAX_PIECE_CHARS)
        const cut = space > 0 ? space : MAX_PIECE_CHARS
        pieces.push(rest.slice(0, cut))
        rest = rest.slice(cut).trim()
      }
      return [...pieces, rest]
    })
    .filter(Boolean)
}

/** Language a reply is read in: guessed from its text, else the UI language. */
export function replySpeech(text: string, uiLang: string): Speech {
  let lang = guessTextLang(text) ?? htmlLang(uiLang) ?? 'uk'
  // Cyrillic with no telling letter under the English UI: an English voice cannot read it.
  if (lang === 'en' && /[\u0400-\u04FF]/.test(text)) lang = 'uk'
  return { text, lang: REPLY_LANG[lang] ?? lang }
}

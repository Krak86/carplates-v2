/**
 * A dictated plate from recognised speech: letter names and number words become plate characters ("а а дванадцять
 * тридцять чотири бе бе"). Only the reading of words lives here; what counts as a plate stays in `plate.ts`.
 */
import { findPlateOrVin, isUaPlate, normalizePlate, repairOcrPlate } from './plate.js'
import type { SpeechLang } from './speech.js'

type NumberWords = {
  units: readonly string[] // 0-9, several spellings per digit separated by "|"
  teens: readonly string[] // 10-19
  tens: readonly string[] // 20, 30 … 90
  hundreds: readonly string[] // 100, 200 … 900 as single words; English says "<digit> hundred" instead
}

type SpokenWords = NumberWords & {
  /** Letter as it goes on the plate → how its name may be written. */
  letters: Readonly<Record<string, string>>
}

const WORDS: Readonly<Record<SpeechLang, SpokenWords>> = {
  ua: {
    units: ['нуль', 'один|одна|одиниця', 'два|дві', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять"],
    teens: [
      'десять',
      'одинадцять',
      'дванадцять',
      'тринадцять',
      'чотирнадцять',
      "п'ятнадцять",
      'шістнадцять',
      'сімнадцять',
      'вісімнадцять',
      "дев'ятнадцять"
    ],
    tens: ['двадцять', 'тридцять', 'сорок', "п'ятдесят", 'шістдесят', 'сімдесят', 'вісімдесят', "дев'яносто"],
    hundreds: ['сто', 'двісті', 'триста', 'чотириста', "п'ятсот", 'шістсот', 'сімсот', 'вісімсот', "дев'ятсот"],
    letters: {
      А: 'а',
      В: 'ве|бе',
      С: 'ес|це',
      Е: 'е',
      Н: 'ен|аш',
      І: 'і',
      К: 'ка',
      М: 'ем',
      О: 'о',
      Р: 'ер',
      P: 'пе',
      Т: 'те',
      Х: 'ха|ікс',
      Y: 'ігрек',
      Z: 'зет'
    }
  },
  ru: {
    units: ['ноль|нуль', 'один|одна|единица', 'два|две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'],
    teens: [
      'десять',
      'одиннадцать',
      'двенадцать',
      'тринадцать',
      'четырнадцать',
      'пятнадцать',
      'шестнадцать',
      'семнадцать',
      'восемнадцать',
      'девятнадцать'
    ],
    tens: ['двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'],
    hundreds: ['сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'],
    letters: {
      А: 'а',
      В: 'вэ|ве|бэ|бе',
      С: 'эс|цэ|це',
      Е: 'е|э',
      Н: 'эн|аш',
      І: 'и',
      К: 'ка',
      М: 'эм',
      О: 'о',
      Р: 'эр',
      P: 'пэ|пе',
      Т: 'тэ|те',
      Х: 'ха|икс',
      Y: 'игрек',
      Z: 'зет|зэт'
    }
  },
  en: {
    units: ['zero|nought', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
    teens: [
      'ten',
      'eleven',
      'twelve',
      'thirteen',
      'fourteen',
      'fifteen',
      'sixteen',
      'seventeen',
      'eighteen',
      'nineteen'
    ],
    tens: ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
    hundreds: [],
    letters: {
      A: 'ay',
      B: 'bee',
      C: 'see|cee',
      E: 'ee',
      H: 'aitch',
      I: 'eye',
      K: 'kay',
      M: 'em',
      O: 'oh',
      P: 'pee',
      T: 'tee',
      X: 'ex',
      Y: 'why',
      Z: 'zed|zee'
    }
  }
}

type NumberKind = 'unit' | 'teen' | 'tens' | 'hundreds'
type Lexicon = { numbers: Map<string, { kind: NumberKind; value: number }>; letters: Map<string, string> }

function buildLexicon({ units, teens, tens, hundreds, letters }: SpokenWords): Lexicon {
  const numbers: Lexicon['numbers'] = new Map()
  const add = (list: readonly string[], kind: NumberKind, value: (index: number) => number): void => {
    list.forEach((spellings, index) => {
      for (const word of spellings.split('|')) numbers.set(word, { kind, value: value(index) })
    })
  }
  add(units, 'unit', i => i)
  add(teens, 'teen', i => 10 + i)
  add(tens, 'tens', i => 20 + 10 * i)
  add(hundreds, 'hundreds', i => 100 * (i + 1))
  const names = Object.entries(letters).flatMap(([letter, spellings]) =>
    spellings.split('|').map(name => [name, letter] as const)
  )
  return { numbers, letters: new Map(names) }
}

const LEXICONS: Readonly<Record<SpeechLang, Lexicon>> = {
  ua: buildLexicon(WORDS.ua),
  ru: buildLexicon(WORDS.ru),
  en: buildLexicon(WORDS.en)
}

/** `glued`: written in one word with digits ("AEO505km"), so its letters are not an ordinary word. */
type Token = { text: string; glued: boolean }

function tokenize(text: string): Token[] {
  const words = text.replace(/[’ʼ`]/g, "'").split(/\s+/)
  return words.flatMap(word => {
    const glued = /\d/.test(word)
    return (word.match(/\d+|[\p{L}']+/gu) ?? []).map(part => ({ text: part, glued }))
  })
}

/** Letters the recogniser already wrote as letters. Lowercase "на 2019 км" stays ordinary text. */
function writtenLetters({ text, glued }: Token): string | null {
  if (text.length > 4) return null
  if (/^[a-z]$/i.test(text)) return text.toUpperCase()
  return glued || text === text.toUpperCase() ? text.toUpperCase() : null
}

/** The number starting at `start`: "сорок п'ять" is one number (45), "нуль нуль сім" is three. */
function readNumber(
  tokens: readonly Token[],
  start: number,
  { numbers }: Lexicon
): { digits: string; next: number } | null {
  let next = start
  const take = (...kinds: NumberKind[]): number | null => {
    const found = numbers.get(tokens[next]?.text.toLowerCase() ?? '')
    if (!found || !kinds.includes(found.kind)) return null
    next += 1
    return found.value
  }
  const tail = (): number | null => {
    const teen = take('teen')
    if (teen !== null) return teen
    const tens = take('tens')
    const unit = take('unit')
    // "двадцять нуль" is two numbers.
    if (tens !== null && unit === 0) next -= 1
    return tens === null ? unit : tens + (unit ?? 0)
  }

  const hundreds = take('hundreds')
  if (hundreds !== null) return { digits: String(hundreds + (tail() ?? 0)), next }
  const value = tail()
  if (value === null) return null
  if (value >= 1 && value <= 9 && tokens[next]?.text.toLowerCase() === 'hundred') {
    next += 1
    return { digits: String(value * 100 + (tail() ?? 0)), next }
  }
  return { digits: String(value), next }
}

/** Plate characters per spoken item, split into runs wherever an ordinary word interrupts. */
function plateRuns(tokens: readonly Token[], lexicon: Lexicon): string[][] {
  const runs: string[][] = [[]]
  for (let i = 0; i < tokens.length;) {
    const token = tokens[i]!
    const number = readNumber(tokens, i, lexicon)
    const piece = /^\d/.test(token.text)
      ? token.text
      : (number?.digits ?? writtenLetters(token) ?? lexicon.letters.get(token.text.toLowerCase()))
    if (piece === undefined) runs.push([])
    else runs.at(-1)!.push(piece)
    i = number?.next ?? i + 1
  }
  return runs.filter(run => run.length > 0)
}

// The recogniser writes a spoken zero as the letter O at times ("AEO505KM").
const O_FOR_ZERO_RE = /^\p{L}{2}(?=[OО]*\d)[\dOО]{4}\p{L}{2}$/u

function asPlate(joined: string): string | null {
  const candidate = O_FOR_ZERO_RE.test(joined) ? repairOcrPlate(joined) : joined
  return isUaPlate(candidate) ? normalizePlate(candidate) : null
}

const PLATE_LENGTH = 8

/** The UA plate said or written in `text`, normalized; `null` when there is none. */
export function spokenToPlate(text: string, lang: SpeechLang): string | null {
  const written = findPlateOrVin(text)
  if (written) return written.kind === 'plate' ? written.value : null

  for (const run of plateRuns(tokenize(text), LEXICONS[lang])) {
    for (let start = 0; start < run.length; start += 1) {
      let joined = ''
      for (let end = start; end < run.length && joined.length < PLATE_LENGTH; end += 1) {
        joined += run[end]
        const plate = joined.length === PLATE_LENGTH ? asPlate(joined) : null
        if (plate) return plate
      }
    }
  }
  return null
}

// A letter pair heard one letter short or one long ("С 1234", "ААА 1234"). Digits are never guessed.
const NEAR_PLATE_RE = /^(\p{L}{1,3})(\d{4})(\p{L}{1,3})$/u

function letterPairs(heard: string): string[] {
  if (heard.length === 2) return [heard]
  if (heard.length === 1) return [heard + heard]
  // Only a doubled letter may be dropped: of three different ones any could be the wrong one.
  const shorter = [...heard].flatMap((letter, i) =>
    letter === heard[i + 1] ? [heard.slice(0, i) + heard.slice(i + 1)] : []
  )
  return [...new Set(shorter)]
}

/**
 * Plates that `text` may stand for, to offer as "did you mean": the one it spells out, else the near misses of a dictated
 * one. These are guesses for the visitor to pick from, never a value to search on its own.
 */
export function guessPlates(text: string, lang: SpeechLang): string[] {
  const exact = spokenToPlate(text, lang)
  if (exact) return [exact]

  const guesses = plateRuns(tokenize(text), LEXICONS[lang]).flatMap(run => {
    const [, head = '', digits = '', tail = ''] = NEAR_PLATE_RE.exec(normalizePlate(run.join(''))) ?? []
    // One letter on both sides is too little to go on ("а 2015 а").
    if (head.length < 2 && tail.length < 2) return []
    return letterPairs(head).flatMap(start => letterPairs(tail).map(end => start + digits + end))
  })
  return [...new Set(guesses.filter(isUaPlate))]
}

export const PERSONAL_DATA_KINDS = ['card', 'iban', 'email', 'phone', 'taxId'] as const
export type PersonalDataKind = (typeof PERSONAL_DATA_KINDS)[number]

export type PersonalDataMatch = { kind: PersonalDataKind; start: number; end: number }

const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])'
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])'

/** Order = priority: a span already taken by an earlier kind is never reported again as a later one (a card is not a phone). */
const PATTERNS: Record<PersonalDataKind, RegExp> = {
  card: new RegExp(`${NOT_WORD_BEFORE}\\d(?:[ -]?\\d){12,18}${NOT_WORD_AFTER}`, 'gu'),
  iban: new RegExp(`${NOT_WORD_BEFORE}UA\\d{2}(?: ?\\d){25}${NOT_WORD_AFTER}`, 'giu'),
  email: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu,
  // Ukrainian numbers (0XX XXX XX XX, +38 / 38 / 00 38 prefix, any common separators) and any "+<country> ..." number.
  phone: new RegExp(
    `${NOT_WORD_BEFORE}(?:(?:\\+|00)?38[\\s-]?)?\\(?0\\d{2}\\)?[\\s.-]?\\d{3}[\\s.-]?\\d{2}[\\s.-]?\\d{2}${NOT_WORD_AFTER}|\\+\\d{1,3}[\\s().-]?\\d(?:[\\s().-]?\\d){7,12}${NOT_WORD_AFTER}`,
    'gu'
  ),
  // A Ukrainian tax number (RNOKPP) is 10 digits; one starting with 0 is read as a phone above.
  taxId: new RegExp(`${NOT_WORD_BEFORE}[1-9]\\d{9}${NOT_WORD_AFTER}`, 'gu')
}

const luhn = (digits: string): boolean => {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return sum % 10 === 0
}

const isValid = (kind: PersonalDataKind, text: string): boolean => {
  if (kind !== 'card') return true
  const digits = text.replace(/\D/g, '')
  return digits.length >= 13 && digits.length <= 19 && luhn(digits)
}

/**
 * Approximate, local check for personal data in free text (bank card with a valid Luhn sum, Ukrainian IBAN, e-mail, phone
 * number, 10-digit tax number). It is a guard against a slip, not a guarantee: names, addresses and anything written in
 * words are not detectable. Plates and VINs are deliberately not reported (the assistant is meant to receive them).
 * Matches are ordered by position and never overlap.
 */
export function detectPersonalData(text: string): PersonalDataMatch[] {
  const found: PersonalDataMatch[] = []
  for (const kind of PERSONAL_DATA_KINDS) {
    for (const m of text.matchAll(PATTERNS[kind])) {
      const start = m.index
      const end = start + m[0].length
      if (!isValid(kind, m[0])) continue
      if (found.some(f => start < f.end && end > f.start)) continue
      found.push({ kind, start, end })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}

/** The kinds present in `text`, each once, in the order of `PERSONAL_DATA_KINDS`. */
export function personalDataKinds(matches: readonly PersonalDataMatch[]): PersonalDataKind[] {
  return PERSONAL_DATA_KINDS.filter(kind => matches.some(m => m.kind === kind))
}

/** `text` with every detected span replaced by `***`. */
export function redactPersonalData(
  text: string,
  matches: readonly PersonalDataMatch[] = detectPersonalData(text)
): string {
  let out = ''
  let at = 0
  for (const m of matches) {
    out += `${text.slice(at, m.start)}***`
    at = m.end
  }
  return out + text.slice(at)
}

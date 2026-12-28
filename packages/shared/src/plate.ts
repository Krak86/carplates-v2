/**
 * Ukrainian plate / VIN normalization.
 *
 * The state registry stores plate numbers in Cyrillic (`ВЕ7116АА`). Users type
 * them however their keyboard is set — Latin `BE7116AA`, mixed case, with spaces
 * or slashes. Every layer (web input, API param, ingest CSV row) MUST run the
 * plate through `normalizePlate` so the query key and the stored key are the same
 * string. This is the single source of truth — never re-implement it elsewhere.
 */

// The 12 Latin letters that have an identical-looking Cyrillic glyph and are the
// only letters that appear on Ukrainian plates. Letters with no lookalike are
// left as-is (a valid plate never contains them).
const LATIN_TO_CYRILLIC: Readonly<Record<string, string>> = {
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  I: 'І',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  T: 'Т',
  X: 'Х'
}

const CYRILLIC_TO_LATIN: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LATIN_TO_CYRILLIC).map(([latin, cyrillic]) => [cyrillic, latin])
)

// `\p{Cf}`: invisible format characters (zero-width space / joiner, direction marks, soft hyphen) that chat apps and web pages leave
// in copied text. JS `\s` does not match them, so a pasted plate would get a key that no registry row has (found by plate.fuzz.test.ts).
const stripped = (input: string): string => input.replace(/[\s/\p{Cf}]+/gu, '').toUpperCase()

/** Latin (and mixed) plate input → canonical uppercase Cyrillic, no spaces or slashes. */
export function normalizePlate(input: string): string {
  return Array.from(stripped(input))
    .map(char => LATIN_TO_CYRILLIC[char] ?? char)
    .join('')
}

/** Canonical Cyrillic plate → Latin transliteration (for external services keyed on Latin). */
export function denormalizePlate(input: string): string {
  return Array.from(stripped(input))
    .map(char => CYRILLIC_TO_LATIN[char] ?? char)
    .join('')
}

// Characters ALPR engines confuse with a look-alike of the other kind, applied by
// slot (letter slot vs digit slot) once the plate's shape is known.
const DIGIT_TO_LETTER: Readonly<Record<string, string>> = { '0': 'O', '1': 'I', '8': 'B', '2': 'Z', '5': 'S' }
const LETTER_TO_DIGIT: Readonly<Record<string, string>> = {
  O: '0',
  О: '0',
  I: '1',
  І: '1',
  B: '8',
  В: '8',
  Z: '2',
  S: '5'
}

// Plate shapes seen in the registry (16.7M rows): L = letter, D = digit.
//   LLDDDDLL  ~91% — current series. Besides the 12 Cyrillic-lookalike letters it uses other
//             Latin letters (Y, Z, J, F, D, G, …): ~6% of rows, e.g. every electric-car series.
//   DDLLDDDD  ~8%  — legacy series with the region-code digits first ("11АА1234").
// Rarer shapes (6 digits, 4 letters, diplomatic, …) are deliberately not matched here.
//   LLLLDDDD  — stacked two-row plates: the top row's letters, then the bottom row's digits.
const PLATE_SHAPES = ['LLDDDDLL', 'DDLLDDDD', 'LLLLDDDD'] as const

const isDigit = (c: string): boolean => c >= '0' && c <= '9'
const isLetter = (c: string): boolean => !isDigit(c) && c.toLowerCase() !== c.toUpperCase()

/**
 * ALPR quirk fix: engines misread look-alikes across the letter/digit boundary
 * (Ukrainian "I" as "1", "O" as "0", "B" as "8", "Z" as "2", and the reverse inside
 * digit blocks). Works by slot: picks the 8-char shape the read already fits best
 * and converts only the chars that sit in the wrong kind of slot — a "1" inside a
 * digit block is a real digit. Ported from v1's `changeSymbols1toI`, generalised.
 * Run this BEFORE normalizePlate (it expects Latin).
 */
export function repairOcrPlate(input: string): string {
  const s = stripped(input)
  if (s.length !== 8) return s // not a UA plate shape — leave alone
  const chars = Array.from(s)
  const fit = (shape: string): number => chars.filter((c, i) => (shape[i] === 'L' ? isLetter(c) : isDigit(c))).length
  // Strictly-better wins, so a tie keeps the earlier (more common) shape.
  const shape = PLATE_SHAPES.reduce((best, candidate) => (fit(candidate) > fit(best) ? candidate : best))
  const fixed = chars.map((c, i) => (shape[i] === 'L' ? (DIGIT_TO_LETTER[c] ?? c) : (LETTER_TO_DIGIT[c] ?? c)))
  // Stacked plate ("AI PA" over "8901") is read top row then bottom row: AIPA8901 → AI8901PA.
  if (shape === 'LLLLDDDD') return [...fixed.slice(0, 2), ...fixed.slice(4), ...fixed.slice(2, 4)].join('')
  return fixed.join('')
}

// Letters after normalizePlate: the 12 Cyrillic look-alikes, or any other Latin letter.
const UA_LEGACY_RE = /^\d{2}[АВСЕНІКМОРТХA-Z]{2}\d{4}$/
const UA_PLATE_RES = [/^[АВСЕНІКМОРТХA-Z]{2}\d{4}[АВСЕНІКМОРТХA-Z]{2}$/, UA_LEGACY_RE, /^[АВСЕНІКМОРТХA-Z]{4}\d{4}$/]

/** True for the legacy region-digits-first shape ("11АА1234"), the one most prone to junk matches. */
export function isLegacyUaPlate(input: string): boolean {
  return UA_LEGACY_RE.test(normalizePlate(input))
}

/** True when the (any-script) input is a complete UA plate in one of the known 8-char shapes. */
export function isUaPlate(input: string): boolean {
  const plate = normalizePlate(input)
  return UA_PLATE_RES.some(re => re.test(plate))
}

// Soviet / early-independence shapes: 4-5 digits + 2-3 region letters ("24320ВА", "1234КИА"), or letter + 4 digits +
// 2 letters ("П8388ДП"). Always 7 characters or fewer, so they never overlap the 8-char shapes above.
const SOVIET_RES = [/^\d{4,5}[А-ЯІЇЄҐ]{2,3}$/, /^[А-ЯІЇЄҐ]\d{4}[А-ЯІЇЄҐ]{2}$/]

/** True when the input looks like a Soviet-era plate (digits then region letters, or a letter + 4 digits + 2 letters). */
export function isSovietPlate(input: string): boolean {
  // Soviet plates were printed with a dash ("808-06 АВ"), which normalizePlate keeps.
  const plate = normalizePlate(input).replaceAll('-', '')
  return SOVIET_RES.some(re => re.test(plate))
}

// Short series without the 8-char shape (tractor / machinery style "АХ22925", 1-3 letters then 3-6 digits, optional letters after).
const SHORT_SERIES_RE = /^[АВСЕНІКМОРТХA-Z]{1,3}\d{3,6}[АВСЕНІКМОРТХA-Z]{0,3}$/

/** True for a short letters + digits series that is neither a full UA plate nor a Soviet one; no registry shape, but wanted lists and auction lots may carry it. */
export function isShortSeriesPlate(input: string): boolean {
  const plate = normalizePlate(input)
  return SHORT_SERIES_RE.test(plate) && !isUaPlate(plate) && !isSovietPlate(plate)
}

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/

/** A query is treated as a VIN when it is 17 chars of the ISO 3779 alphabet (no I, O, Q). */
export function isVin(input: string): boolean {
  return VIN_RE.test(input.replace(/\s+/g, '').toUpperCase())
}

export type PlateOrVin = { kind: 'plate' | 'vin'; value: string }

const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])'
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])'
const VIN_IN_TEXT_RE = new RegExp(`${NOT_WORD_BEFORE}[A-Za-z0-9]{17}${NOT_WORD_AFTER}`, 'gu')
// Written together in any case, or with separators only in capitals: "топ 10 на 2019" must not read as the plate "10НА2019".
const PLATE_IN_TEXT_RES = [
  '\\p{L}{2}\\d{4}\\p{L}{2}|\\d{2}\\p{L}{2}\\d{4}|\\p{L}{4}\\d{4}',
  '\\p{Lu}{2}[ -]?\\d{4}[ -]?\\p{Lu}{2}|\\d{2}[ -]?\\p{Lu}{2}[ -]?\\d{4}'
].map(shape => new RegExp(`${NOT_WORD_BEFORE}(?:${shape})${NOT_WORD_AFTER}`, 'gu'))

/**
 * The first VIN, else UA plate, written inside free text (a chat question), normalized. Only the 8-char plate shapes:
 * the Soviet and short series would also match ordinary words with numbers ("2000 км").
 */
export function findPlateOrVin(text: string): PlateOrVin | null {
  for (const [match] of text.matchAll(VIN_IN_TEXT_RE)) {
    if (/\d/.test(match) && isVin(match)) return { kind: 'vin', value: match.toUpperCase() }
  }
  for (const re of PLATE_IN_TEXT_RES) {
    for (const [match] of text.matchAll(re)) {
      const plate = normalizePlate(match.replaceAll('-', ''))
      if (isUaPlate(plate)) return { kind: 'plate', value: plate }
    }
  }
  return null
}

/** Classify a raw search box / URL value. */
export function classifyQuery(input: string): 'vin' | 'plate' {
  return isVin(input) ? 'vin' : 'plate'
}

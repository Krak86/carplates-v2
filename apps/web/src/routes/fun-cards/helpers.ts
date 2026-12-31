import { isUaPlate, isVin, normalizePlate, REGIONS, vdbVehicleClass, type Registration } from '@carplates/shared'
import { z } from 'zod'

import { CAR_PRESETS, presetBrand, randomPreset } from '@/lib/racer/presets'

import {
  CATEGORIES,
  DOC_KINDS,
  PHOTO_ASPECT,
  WATERMARK_OPACITY,
  type CardStyle,
  type Category,
  type CropRect,
  type DocKind,
  type FieldDef,
  type Fields,
  type PhotoAdjust,
  DEFAULT_PHOTO_ADJUST,
  type Rgb
} from './types'

export type Rng = () => number

/** Every field of each document, in the order the editor lists them. */
export const FIELD_DEFS: Readonly<Record<DocKind, readonly FieldDef[]>> = {
  licence: [
    { key: 'surname', type: 'bi' },
    { key: 'name', type: 'bi' },
    { key: 'birth', type: 'date' },
    { key: 'birthPlace', type: 'bi' },
    { key: 'issued', type: 'date' },
    { key: 'expires', type: 'date' },
    { key: 'issuer', type: 'bi' },
    { key: 'number', type: 'code' }
  ],
  registration: [
    { key: 'number', type: 'code' },
    { key: 'plate', type: 'code' },
    { key: 'brand', type: 'text' },
    { key: 'model', type: 'text' },
    { key: 'year', type: 'text' },
    { key: 'color', type: 'bi' },
    { key: 'owner', type: 'bi' },
    { key: 'vin', type: 'code' },
    { key: 'regDate', type: 'date' },
    { key: 'fuel', type: 'text' },
    { key: 'body', type: 'text' },
    { key: 'engine', type: 'text' },
    { key: 'mass', type: 'text' },
    { key: 'seats', type: 'text' }
  ],
  policy: [
    { key: 'insurer', type: 'text' },
    { key: 'policyNo', type: 'code' },
    { key: 'plate', type: 'code' },
    { key: 'brand', type: 'text' },
    { key: 'model', type: 'text' },
    { key: 'holder', type: 'bi' },
    { key: 'start', type: 'date' },
    { key: 'end', type: 'date' },
    { key: 'bonus', type: 'text' }
  ]
}

export const latKey = (key: string): string => `${key}Lat`
export const catKey = (cat: Category): string => `cat.${cat}`
export const hideKey = (key: string): string => `hide.${key}`
export const isHidden = (fields: Fields, key: string): boolean => fields[hideKey(key)] === '1'

export function parseDocKind(value: string | null | undefined): DocKind | null {
  return DOC_KINDS.find(kind => kind === value) ?? null
}

// ---------------------------------------------------------------- transliteration

// КМУ №55 of 27.01.2010, table 1. `initial` is used at the start of a word, `inner` elsewhere.
const UA_TO_LAT: Readonly<Record<string, readonly [initial: string, inner: string]>> = {
  а: ['a', 'a'],
  б: ['b', 'b'],
  в: ['v', 'v'],
  г: ['h', 'h'],
  ґ: ['g', 'g'],
  д: ['d', 'd'],
  е: ['e', 'e'],
  є: ['ye', 'ie'],
  ж: ['zh', 'zh'],
  з: ['z', 'z'],
  и: ['y', 'y'],
  і: ['i', 'i'],
  ї: ['yi', 'i'],
  й: ['y', 'i'],
  к: ['k', 'k'],
  л: ['l', 'l'],
  м: ['m', 'm'],
  н: ['n', 'n'],
  о: ['o', 'o'],
  п: ['p', 'p'],
  р: ['r', 'r'],
  с: ['s', 's'],
  т: ['t', 't'],
  у: ['u', 'u'],
  ф: ['f', 'f'],
  х: ['kh', 'kh'],
  ц: ['ts', 'ts'],
  ч: ['ch', 'ch'],
  ш: ['sh', 'sh'],
  щ: ['shch', 'shch'],
  ю: ['yu', 'iu'],
  я: ['ya', 'ia']
}
const SOFT_SIGNS = new Set(['ь', "'", '’', 'ʼ', '`'])

const isLetter = (char: string | undefined): boolean => !!char && char.toLowerCase() !== char.toUpperCase()
const isUpper = (char: string | undefined): boolean => isLetter(char) && char === char?.toUpperCase()

/** Keeps the case of the source letter: a capital becomes Title case, or all caps inside an all-caps word. */
function withCase(
  piece: string,
  source: string,
  nextSource: string | undefined,
  prevSource: string | undefined
): string {
  if (!isUpper(source)) return piece
  const inCapsWord = isUpper(nextSource) || (isUpper(prevSource) && !isLetter(nextSource))
  return inCapsWord ? piece.toUpperCase() : piece.charAt(0).toUpperCase() + piece.slice(1)
}

/** Ukrainian Cyrillic → Latin as in the passport rules (КМУ №55): "Зг" is "Zgh", ь and apostrophes are dropped. */
export function translitUa(input: string): string {
  const chars = Array.from(input)
  let out = ''
  chars.forEach((char, i) => {
    const low = char.toLowerCase()
    const prev = chars[i - 1]
    const next = chars[i + 1]
    if (SOFT_SIGNS.has(low)) return
    const pair = UA_TO_LAT[low]
    if (!pair) {
      out += char
      return
    }
    const initial = !isLetter(prev) && !SOFT_SIGNS.has(prev ?? '')
    let piece = initial ? pair[0] : pair[1]
    if (low === 'г' && prev?.toLowerCase() === 'з') piece = 'gh'
    out += withCase(piece, char, next, prev)
  })
  return out
}

// Longest first. Best-effort reverse of the table above: the result is only a starting point the user edits.
const LAT_TO_UA: ReadonlyArray<readonly [string, string, string?]> = [
  ['shch', 'щ'],
  ['zgh', 'зг'],
  ['zh', 'ж'],
  ['kh', 'х'],
  ['ts', 'ц'],
  ['ch', 'ч'],
  ['sh', 'ш'],
  ['ye', 'є'],
  ['yi', 'ї'],
  ['yu', 'ю'],
  ['ya', 'я'],
  ['ie', 'є'],
  ['iu', 'ю'],
  ['ia', 'я'],
  ['a', 'а'],
  ['b', 'б'],
  ['v', 'в'],
  ['h', 'г'],
  ['g', 'ґ'],
  ['d', 'д'],
  ['e', 'е'],
  ['z', 'з'],
  ['y', 'и'],
  ['i', 'і'],
  ['j', 'й'],
  ['k', 'к'],
  ['c', 'к'],
  ['q', 'к'],
  ['l', 'л'],
  ['m', 'м'],
  ['n', 'н'],
  ['o', 'о'],
  ['p', 'п'],
  ['r', 'р'],
  ['s', 'с'],
  ['t', 'т'],
  ['u', 'у'],
  ['f', 'ф'],
  ['w', 'в'],
  ['x', 'кс']
]

/** Latin → Ukrainian Cyrillic, best effort (`translitUa` inverse for names written by the table). */
export function translitLatToUa(input: string): string {
  const chars = Array.from(input)
  let out = ''
  let i = 0
  while (i < chars.length) {
    const rest = chars
      .slice(i, i + 4)
      .join('')
      .toLowerCase()
    const hit = LAT_TO_UA.find(([lat]) => rest.startsWith(lat))
    if (!hit) {
      out += chars[i]
      i += 1
      continue
    }
    const source = chars[i] ?? ''
    const len = hit[0].length
    const next = chars[i + len]
    out += withCase(hit[1], source, next, chars[i - 1])
    i += len
  }
  return out
}

/** Writes one side of a Cyrillic / Latin pair and fills the other side from it. */
export function setBilingual(fields: Fields, key: string, side: 'cyr' | 'lat', value: string): Fields {
  return side === 'cyr'
    ? { ...fields, [key]: value, [latKey(key)]: translitUa(value) }
    : { ...fields, [latKey(key)]: value, [key]: translitLatToUa(value) }
}

// ---------------------------------------------------------------- random data

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)] as T
const int = (min: number, max: number, rng: Rng): number => min + Math.floor(rng() * (max - min + 1))
const digits = (n: number, rng: Rng): string => Array.from({ length: n }, () => int(0, 9, rng)).join('')
const pad = (n: number, len = 2): string => String(n).padStart(len, '0')

/** Cyrillic letters that exist on Ukrainian plates (they look the same in Latin). */
const PLATE_LETTERS = Array.from('АВСЕНІКМОРТХ')
const VIN_CHARS = Array.from('ABCDEFGHJKLMNPRSTUVWXYZ0123456789')

const MALE_NAMES = [
  'Олександр',
  'Андрій',
  'Богдан',
  'Василь',
  'Григорій',
  'Дмитро',
  'Євген',
  'Іван',
  'Максим',
  'Микола',
  'Олег',
  'Петро',
  'Тарас',
  'Юрій',
  'Ярослав'
]
const FEMALE_NAMES = [
  'Олена',
  'Анна',
  'Богдана',
  'Валентина',
  'Галина',
  'Дарина',
  'Євгенія',
  'Ірина',
  'Марія',
  'Наталія',
  'Оксана',
  'Софія',
  'Тетяна',
  'Юлія',
  'Ярослава'
]
const SURNAMES = [
  'Шевченко',
  'Коваленко',
  'Бондаренко',
  'Мельник',
  'Ткаченко',
  'Кравченко',
  'Захарченко',
  'Гриценко',
  'Лисенко',
  'Мазепа',
  'Яременко',
  'Сердюк',
  'Гончаренко',
  'Зінченко',
  'Щербак',
  'Шевчук',
  'Кучерявий',
  'Лановий',
  'Яблонський',
  'Заєць'
]
const CITIES = [
  'Київ',
  'Львів',
  'Харків',
  'Одеса',
  'Дніпро',
  'Запоріжжя',
  'Вінниця',
  'Полтава',
  'Чернігів',
  'Житомир',
  'Ужгород',
  'Луцьк',
  'Черкаси',
  'Суми',
  'Івано-Франківськ'
]
const INSURERS = ['FUN Insurance', 'Весела Страхова', 'Страхова Бавлена']
const FUELS = ['Бензин', 'Дизель', 'Газ/бензин', 'Електро', 'Гібрид']
const BODIES = ['Седан', 'Універсал', 'Хетчбек', 'Позашляховик', 'Мінівен', 'Купе']
const COLORS = [
  { cyr: 'Білий', hex: '#f2f2f2' },
  { cyr: 'Чорний', hex: '#1a1a1a' },
  { cyr: 'Сірий', hex: '#808080' },
  { cyr: 'Сріблястий', hex: '#c0c0c0' },
  { cyr: 'Синій', hex: '#1f3f9f' },
  { cyr: 'Червоний', hex: '#c0202a' },
  { cyr: 'Зелений', hex: '#2d7a3a' },
  { cyr: 'Жовтий', hex: '#f2c200' },
  { cyr: 'Помаранчевий', hex: '#f08020' },
  { cyr: 'Коричневий', hex: '#6b4423' }
]

function hexDistance(a: string, b: string): number {
  const rgb = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const [ar = 0, ag = 0, ab = 0] = rgb(a)
  const [br = 0, bg = 0, bb = 0] = rgb(b)
  return (ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2
}

/** The registry-style colour word nearest to a `#rrggbb` paint. */
export function colorNameForHex(hex: string): string {
  let best = COLORS[0]
  let bestDistance = Infinity
  for (const color of COLORS) {
    const d = hexDistance(hex, color.hex)
    if (d < bestDistance) {
      best = color
      bestDistance = d
    }
  }
  return best?.cyr ?? 'Білий'
}

function biPair(key: string, cyr: string): Fields {
  return { [key]: cyr, [latKey(key)]: translitUa(cyr) }
}

export function formatDate(date: Date): string {
  return `${pad(date.getUTCDate())}.${pad(date.getUTCMonth() + 1)}.${date.getUTCFullYear()}`
}

/** `DD.MM.YYYY` → a UTC date, or null for anything that is not a real calendar day. */
export function parseDate(value: string): Date | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim())
  if (!m) return null
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}

const addYears = (date: Date, years: number): Date =>
  new Date(Date.UTC(date.getUTCFullYear() + years, date.getUTCMonth(), Math.min(date.getUTCDate(), 28)))
const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * 86_400_000)

/** A plate that looks like the real thing: a region pair from `REGIONS`, four digits, a letter pair. */
export function randomPlate(rng: Rng = Math.random): string {
  const regionPairs = Object.keys(REGIONS).filter(pair => Array.from(pair).length === 2)
  const region = pick(regionPairs, rng)
  return `${region}${digits(4, rng)}${pick(PLATE_LETTERS, rng)}${pick(PLATE_LETTERS, rng)}`
}

/** Made-up VIN-like id. The `FUN` prefix is no real manufacturer code, so it never matches a real car. */
export function randomVin(rng: Rng = Math.random): string {
  return `FUN${Array.from({ length: 14 }, () => pick(VIN_CHARS, rng)).join('')}`
}

function randomPerson(rng: Rng): { surname: string; name: string } {
  const female = rng() < 0.5
  let surname = pick(SURNAMES, rng)
  if (female) surname = surname.replace(/ий$/, 'а').replace(/ський$/, 'ська')
  return { surname, name: pick(female ? FEMALE_NAMES : MALE_NAMES, rng) }
}

function randomCar(rng: Rng): { brand: string; model: string; year: string; color: string } {
  const body = pick(Object.keys(CAR_PRESETS) as Array<keyof typeof CAR_PRESETS>, rng)
  const preset = randomPreset(body)
  const brand = presetBrand(preset)
  const rest = preset.label.slice(brand.length).trim()
  const year = /\((\d{4})\)/.exec(rest)?.[1] ?? String(int(2005, 2024, rng))
  return { brand, model: rest.replace(/\s*\(\d{4}\)/, '').trim(), year, color: colorNameForHex(preset.color) }
}

/** Generators by field key; each returns the keys it fills, so a Cyrillic / Latin pair is set together. */
const GENERATORS: Readonly<Record<string, (rng: Rng, fields: Fields, now: Date) => Fields>> = {
  surname: rng => biPair('surname', randomPerson(rng).surname),
  name: rng => biPair('name', randomPerson(rng).name),
  owner: rng => {
    const p = randomPerson(rng)
    return biPair('owner', `${p.surname} ${p.name}`)
  },
  holder: rng => {
    const p = randomPerson(rng)
    return biPair('holder', `${p.surname} ${p.name}`)
  },
  birth: (rng, _f, now) => ({ birth: formatDate(addDays(addYears(now, -int(19, 65, rng)), -int(0, 364, rng))) }),
  birthPlace: rng => biPair('birthPlace', pick(CITIES, rng)),
  issued: (rng, _f, now) => ({ issued: formatDate(addDays(now, -int(30, 365 * 6, rng))) }),
  expires: (_rng, fields, now) => {
    const issued = parseDate(fields.issued ?? '') ?? now
    return { expires: formatDate(addYears(issued, 15)) }
  },
  issuer: rng => biPair('issuer', `FUN Центр ${digits(4, rng)}`),
  number: rng => ({
    number: `${pick(PLATE_LETTERS, rng)}${pick(PLATE_LETTERS, rng)}${pick(PLATE_LETTERS, rng)} ${digits(6, rng)}`
  }),
  plate: rng => ({ plate: randomPlate(rng) }),
  brand: rng => {
    const car = randomCar(rng)
    return { brand: car.brand, model: car.model, year: car.year }
  },
  model: (rng, fields) => {
    const brand = fields.brand ?? ''
    const same = Object.values(CAR_PRESETS)
      .flat()
      .filter(preset => presetBrand(preset) === brand)
    const preset = same.length ? pick(same, rng) : randomPreset('sedan')
    return {
      model: preset.label
        .slice(presetBrand(preset).length)
        .replace(/\s*\(\d{4}\)/, '')
        .trim()
    }
  },
  year: rng => ({ year: String(int(2005, 2025, rng)) }),
  color: rng => biPair('color', pick(COLORS, rng).cyr),
  vin: rng => ({ vin: randomVin(rng) }),
  regDate: (rng, _f, now) => ({ regDate: formatDate(addDays(now, -int(30, 365 * 8, rng))) }),
  fuel: rng => ({ fuel: pick(FUELS, rng) }),
  body: rng => ({ body: pick(BODIES, rng) }),
  engine: rng => ({ engine: String(pick([998, 1397, 1598, 1968, 1998, 2487, 2995], rng)) }),
  mass: rng => ({ mass: String(int(900, 2400, rng)) }),
  seats: rng => ({ seats: String(pick([2, 4, 5, 5, 5, 7], rng)) }),
  insurer: rng => ({ insurer: pick(INSURERS, rng) }),
  policyNo: rng => ({ policyNo: `FUN ${digits(9, rng)}` }),
  start: (rng, _f, now) => ({ start: formatDate(addDays(now, -int(0, 300, rng))) }),
  end: (_rng, fields, now) => {
    const start = parseDate(fields.start ?? '') ?? now
    return { end: formatDate(addDays(addYears(start, 1), -1)) }
  },
  bonus: rng => ({ bonus: `Бонус-малус ${pick(['0.8', '0.9', '1', '1.2', '1.5'], rng)}` })
}

/** Re-rolls one field (and its Latin side); returns the whole map with the change merged in. */
export function randomizeField(fields: Fields, key: string, rng: Rng = Math.random, now: Date = new Date()): Fields {
  const generate = GENERATORS[key]
  return generate ? { ...fields, ...generate(rng, fields, now) } : fields
}

/** A full random set for a document. Shown / hidden flags, categories and style are kept apart (see `defaultFields`). */
export function randomFields(doc: DocKind, rng: Rng = Math.random, now: Date = new Date()): Fields {
  let fields: Fields = {}
  // Dependencies first: `brand` before `model`, `issued` before `expires`, `start` before `end`.
  const order = [...FIELD_DEFS[doc]].sort((a, b) => dependencyRank(a.key) - dependencyRank(b.key))
  for (const def of order) fields = randomizeField(fields, def.key, rng, now)
  if (doc === 'licence') fields[catKey('B')] = fields.issued ?? formatDate(now)
  return fields
}

const DEPENDENT = new Set(['model', 'expires', 'end'])
const dependencyRank = (key: string): number => (DEPENDENT.has(key) ? 1 : 0)

/** Every shown field of a document is keyed; a document with no `fields` yet gets a fresh random one. */
export function defaultFields(doc: DocKind): Fields {
  return randomFields(doc)
}

/** Which licence categories are ticked, in print order. */
export function selectedCategories(fields: Fields): Category[] {
  return CATEGORIES.filter(cat => catKey(cat) in fields)
}

export function toggleCategory(fields: Fields, cat: Category, now: Date = new Date()): Fields {
  const next = { ...fields }
  if (catKey(cat) in next) delete next[catKey(cat)]
  else next[catKey(cat)] = fields.issued ?? formatDate(now)
  return next
}

export function clampStyle(style: CardStyle): CardStyle {
  const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(n)))
  return {
    ...style,
    watermarkOpacity: clamp(style.watermarkOpacity, WATERMARK_OPACITY.min, WATERMARK_OPACITY.max),
    gloss: clamp(style.gloss, 0, 100),
    wear: clamp(style.wear, 0, 100)
  }
}

// ---------------------------------------------------------------- lookup prefill

export type VehicleSource = Partial<
  Pick<
    Registration,
    | 'plate'
    | 'brand'
    | 'model'
    | 'makeYear'
    | 'color'
    | 'kind'
    | 'body'
    | 'fuel'
    | 'capacity'
    | 'ownWeight'
    | 'totalWeight'
    | 'vin'
    | 'dReg'
  >
>

const lower = (value: string | null | undefined): string => value?.trim().toLowerCase() ?? ''
const capitalize = (value: string): string => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value)

const TRAILER_KINDS = ['ПРИЧІП', 'НАПІВПРИЧІП', 'ПРИЧЕП', 'ПОЛУПРИЦЕП']

/** The licence category a vehicle needs: car B, motorbike A (moped A1), truck / bus by laden mass, trailer BE / CE. */
export function categoryForVehicle(kind: string | null | undefined, totalWeight?: number | null): Category {
  const upper = kind?.trim().toUpperCase() ?? ''
  if (TRAILER_KINDS.some(prefix => upper.startsWith(prefix))) return totalWeight && totalWeight > 3500 ? 'CE' : 'BE'
  const heavy = totalWeight ?? 0
  switch (vdbVehicleClass(kind)) {
    case 'motorcycle':
      return upper === 'МОПЕД' ? 'A1' : 'A'
    case 'truck':
      return heavy > 7500 ? 'C' : heavy > 3500 ? 'C1' : 'B'
    case 'bus':
      return heavy > 0 && heavy <= 7500 ? 'D1' : 'D'
    default:
      return 'B'
  }
}

/** Fields a registry row fills for each document; person fields are never taken from the registry. */
export function prefillFromLookup(doc: DocKind, source: VehicleSource, now: Date = new Date()): Fields {
  const fields: Fields = {}
  const plate = source.plate ? normalizePlate(source.plate) : ''
  if (doc === 'licence') {
    fields[catKey(categoryForVehicle(source.kind, source.totalWeight))] = formatDate(now)
    return fields
  }
  if (plate) fields.plate = plate
  if (source.brand)
    fields.brand = source.brand.trim().length <= 3 ? source.brand.trim().toUpperCase() : capitalize(lower(source.brand))
  if (source.model) fields.model = source.model.trim()
  if (doc === 'policy') return fields
  if (source.makeYear) fields.year = String(source.makeYear)
  if (source.color) Object.assign(fields, biPair('color', capitalize(lower(source.color))))
  if (source.body) fields.body = capitalize(lower(source.body))
  if (source.fuel) fields.fuel = capitalize(lower(source.fuel))
  if (source.capacity) fields.engine = String(source.capacity)
  if (source.ownWeight) fields.mass = String(source.ownWeight)
  if (source.vin) fields.vin = source.vin.toUpperCase()
  if (source.dReg) {
    const date = new Date(source.dReg)
    if (!Number.isNaN(date.getTime())) fields.regDate = formatDate(date)
  }
  return fields
}

// ---------------------------------------------------------------- URL params

/** `/fun-cards?doc=&cat=&plate=&vin=`: route params are untrusted, so each bad value is dropped on its own. */
export const funCardsParamsSchema = z.object({
  doc: z.enum(DOC_KINDS).optional().catch(undefined),
  cat: z.enum(CATEGORIES).optional().catch(undefined),
  plate: z.string().max(16).transform(normalizePlate).refine(isUaPlate).optional().catch(undefined),
  vin: z
    .string()
    .max(17)
    .transform(vin => vin.trim().toUpperCase())
    .refine(isVin)
    .optional()
    .catch(undefined),
  /** A share link (`share.ts`): decoded and validated there, only its length is capped here. */
  c: z.string().max(8000).optional().catch(undefined)
})
export type FunCardsParams = z.infer<typeof funCardsParamsSchema>

export function parseFunCardsParams(search: URLSearchParams): FunCardsParams {
  return funCardsParamsSchema.parse(Object.fromEntries(search))
}

// ---- Photo pipeline: crop maths and pixel ops (canvas glue lives in photo.ts) ----

/** Structurally an `ImageData`; a plain `{ data }` works too (tests). */
type PixelData = { data: Uint8ClampedArray }

/** Red / blue gain at warmth 100. */
const WARMTH_GAIN = 0.2

const luma = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b

/** The biggest centred 3:4 portrait rectangle inside an image. */
export function centreCrop(width: number, height: number): CropRect {
  const w = Math.min(width, Math.floor(height * PHOTO_ASPECT))
  const h = Math.floor(w / PHOTO_ASPECT)
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), width: w, height: h }
}

/** A 3:4 portrait crop around a detected face box (the face fills ~55 % of the height), kept inside the image. */
export function faceCrop(face: CropRect, imageWidth: number, imageHeight: number): CropRect {
  const maxHeight = Math.min(imageHeight, imageWidth / PHOTO_ASPECT)
  const h = Math.min(face.height / 0.55, maxHeight)
  const w = h * PHOTO_ASPECT
  const cx = face.x + face.width / 2
  const cy = face.y + face.height / 2
  const x = Math.min(Math.max(cx - w / 2, 0), imageWidth - w)
  const y = Math.min(Math.max(cy - h / 2, 0), imageHeight - h)
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) }
}

/** Per-channel histogram stretch: the darkest and brightest `clip` share of each channel is cut, the rest spans 0-255. */
export function autoLevels(image: PixelData, clip = 0.005): void {
  const { data } = image
  const pixels = data.length / 4
  if (pixels === 0) return
  for (let channel = 0; channel < 3; channel++) {
    const histogram = new Uint32Array(256)
    for (let i = channel; i < data.length; i += 4) histogram[data[i] ?? 0] = (histogram[data[i] ?? 0] ?? 0) + 1
    const cut = Math.floor(pixels * clip)
    let lo = 0
    for (let seen = 0; lo < 255 && seen + (histogram[lo] ?? 0) <= cut; lo++) seen += histogram[lo] ?? 0
    let hi = 255
    for (let seen = 0; hi > lo && seen + (histogram[hi] ?? 0) <= cut; hi--) seen += histogram[hi] ?? 0
    // A flat channel has nothing to stretch.
    if (hi - lo < 8) continue
    const scale = 255 / (hi - lo)
    for (let i = channel; i < data.length; i += 4) data[i] = ((data[i] ?? 0) - lo) * scale
  }
}

/**
 * Brightness, contrast, warmth and saturation in -100..100 (0 = unchanged), then optional grayscale; alpha is untouched.
 */
export function adjustPixels(
  image: PixelData,
  brightness: number,
  contrast: number,
  grayscale: boolean,
  warmth = 0,
  saturation = 0
): void {
  const { data } = image
  const shift = brightness * 2.55
  const c = contrast * 2.55
  const factor = (259 * (c + 255)) / (255 * (259 - c))
  const cast = (warmth / 100) * WARMTH_GAIN
  const vivid = 1 + saturation / 100
  for (let i = 0; i < data.length; i += 4) {
    let r = (factor * ((data[i] ?? 0) + shift - 128) + 128) * (1 + cast)
    let g = factor * ((data[i + 1] ?? 0) + shift - 128) + 128
    let b = (factor * ((data[i + 2] ?? 0) + shift - 128) + 128) * (1 - cast)
    if (saturation !== 0) {
      const y = luma(r, g, b)
      r = y + (r - y) * vivid
      g = y + (g - y) * vivid
      b = y + (b - y) * vivid
    }
    if (grayscale) r = g = b = luma(r, g, b)
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }
}

/** The whole lighting pass in a fixed order: levels, then the sliders, then grayscale. */
export function applyPhotoAdjust(image: PixelData, adjust: PhotoAdjust, grayscale: boolean): void {
  if (adjust.autoLevels) autoLevels(image)
  const { brightness, contrast, warmth, saturation } = adjust
  if (brightness !== 0 || contrast !== 0 || warmth !== 0 || saturation !== 0 || grayscale)
    adjustPixels(image, brightness, contrast, grayscale, warmth, saturation)
}

/** Blends `colour` in behind the person; `alpha` holds one byte per pixel (255 = keep the photo). */
export function applyBackground(image: PixelData, alpha: ArrayLike<number>, colour: Rgb, grayscale: boolean): void {
  const { data } = image
  const [r, g, b] = colour
  const grey = luma(r, g, b)
  const back = grayscale ? [grey, grey, grey] : [r, g, b]
  for (let i = 0; i < alpha.length; i++) {
    const keep = (alpha[i] ?? 0) / 255
    for (let c = 0; c < 3; c++) {
      const under = back[c] ?? 0
      data[i * 4 + c] = under + ((data[i * 4 + c] ?? 0) - under) * keep
    }
  }
}

/** A face darker / lighter than this median luma may be nudged; the range is wide so skin tone is left alone. */
const FACE_LUMA = { low: 70, high: 200 }

/** The value below which `share` of the histogram lies. */
function percentile(histogram: Uint32Array, total: number, share: number): number {
  let seen = 0
  for (let value = 0; value < 256; value++) {
    seen += histogram[value] ?? 0
    if (seen > total * share) return value
  }
  return 255
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(value)))

/**
 * One-click colour fix for the cropped, unadjusted photo, as slider values. Exposure is judged on the face (else the
 * centre) and only when the whole frame agrees, so a dark skin tone in a well-lit photo is not lightened. The colour
 * cast is read from near-grey pixels only, so a blue sea or a green wall does not tint the face.
 */
export function suggestAdjust(
  image: PixelData & { width: number; height: number },
  face: CropRect | null
): PhotoAdjust {
  const { data, width, height } = image
  // The middle of the face box: no hair, no background.
  const area = face
    ? {
        x: face.x + face.width * 0.2,
        y: face.y + face.height * 0.2,
        width: face.width * 0.6,
        height: face.height * 0.6
      }
    : { x: width * 0.25, y: height * 0.2, width: width * 0.5, height: height * 0.5 }
  const all = new Uint32Array(256)
  const subject = new Uint32Array(256)
  let subjectCount = 0
  let chroma = 0
  let neutralCount = 0
  let neutralRed = 0
  let neutralBlue = 0
  const count = width * height
  for (let p = 0; p < count; p++) {
    const r = data[p * 4] ?? 0
    const g = data[p * 4 + 1] ?? 0
    const b = data[p * 4 + 2] ?? 0
    const y = Math.round(luma(r, g, b))
    all[y] = (all[y] ?? 0) + 1
    const spread = Math.max(r, g, b) - Math.min(r, g, b)
    chroma += spread
    if (spread < 30 && y > 60 && y < 220) {
      neutralCount++
      neutralRed += r
      neutralBlue += b
    }
    const col = p % width
    const row = Math.floor(p / width)
    if (col >= area.x && col < area.x + area.width && row >= area.y && row < area.y + area.height) {
      subject[y] = (subject[y] ?? 0) + 1
      subjectCount++
    }
  }
  if (count === 0) return { ...DEFAULT_PHOTO_ADJUST, autoLevels: false }

  const darkest = percentile(all, count, 0.01)
  const brightest = percentile(all, count, 0.99)
  const median = subjectCount > 0 ? percentile(subject, subjectCount, 0.5) : 128
  let brightness = 0
  if (median < FACE_LUMA.low && brightest < 210) brightness = clamp((FACE_LUMA.low - median) / 2.55, 0, 25)
  else if (median > FACE_LUMA.high && darkest > 40) brightness = clamp((FACE_LUMA.high - median) / 2.55, -25, 0)

  const range = brightest - darkest
  // A flat frame has nothing to stretch.
  const contrast = range >= 8 && range < 180 ? clamp((180 - range) / 4, 0, 20) : 0
  const meanChroma = chroma / count
  // Under 4 is a black-and-white photo: leave it that way.
  const saturation = meanChroma > 4 && meanChroma < 40 ? clamp((40 - meanChroma) / 2, 0, 15) : 0
  const cast = neutralCount > count * 0.05 ? (neutralBlue - neutralRed) / Math.max(1, neutralBlue + neutralRed) : 0
  // Only 70 % of the measured cast is removed: a full correction looks cold.
  const warmth = clamp((cast / WARMTH_GAIN) * 70, -30, 30)

  return { autoLevels: false, brightness, contrast, warmth, saturation }
}

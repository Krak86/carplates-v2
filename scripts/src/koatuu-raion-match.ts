/**
 * Pure part of the KOATUU (old settlement code) → 2020 raion crosswalk. The source has both code lists but no mapping,
 * so settlements are matched by name inside an oblast. Anything not certain is unresolved, never guessed.
 */

export type CodeRow = { code: string; name: string; level: string; category: string }

export type Raion = { oblast: string; raion: string }

export type Method = 'name' | 'old-raion' | 'city' | 'city-district'

export type Unresolved = 'no-name' | 'ambiguous' | 'not-settlement'

export type Resolution = (Raion & { method: Method }) | { method: null; reason: Unresolved }

/** First two digits of both KOATUU and KATOTTG → `o` in `ukraine-alarm-raions.geojson`. */
export const OBLASTS: Record<string, string> = {
  '01': 'Автономна Республіка Крим',
  '05': 'Вінницька',
  '07': 'Волинська',
  '12': 'Дніпропетровська',
  '14': 'Донецька',
  '18': 'Житомирська',
  '21': 'Закарпатська',
  '23': 'Запорізька',
  '26': 'Івано-Франківська',
  '32': 'Київська',
  '35': 'Кіровоградська',
  '44': 'Луганська',
  '46': 'Львівська',
  '48': 'Миколаївська',
  '51': 'Одеська',
  '53': 'Полтавська',
  '56': 'Рівненська',
  '59': 'Сумська',
  '61': 'Тернопільська',
  '63': 'Харківська',
  '65': 'Херсонська',
  '68': 'Хмельницька',
  '71': 'Черкаська',
  '73': 'Чернівецька',
  '74': 'Чернігівська',
  '80': 'Київ',
  '85': 'Севастополь'
}

/** Cities that are one feature on the map: every code under them goes there. */
const WHOLE_CITIES = new Set(['80', '85'])

/**
 * Raions whose level-2 row is missing from the source (its settlements are there). Keyed by KATOTTG `UA` + oblast +
 * raion digits.
 */
export const MISSING_RAIONS: Record<string, string> = {
  UA0108: 'Євпаторійський',
  UA0110: 'Керченський',
  UA0112: 'Курманський',
  UA0114: 'Перекопський',
  UA0118: 'Феодосійський',
  UA0120: 'Ялтинський',
  UA1204: "Кам'янський",
  UA6308: "Куп'янський",
  UA6802: "Кам'янець-Подільський"
}

const CITY = 'М'
const CITY_DISTRICT = 'Р'

export function nameKey(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’ʼ‘`´]/g, "'")
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

export function raionNames(katottg: readonly CodeRow[]): Map<string, string> {
  const names = new Map(Object.entries(MISSING_RAIONS))
  for (const r of katottg) {
    if (r.level !== '2') continue
    names.set(
      r.code.slice(0, 6),
      r.name
        .replace(/\s*\(.*\)\s*$/, '')
        .replace(/\s+район$/, '')
        .trim()
    )
  }
  return names
}

type Candidate = { raion: string; category: string }

/** `oblast digits|name` → the settlements of that name, with their new raion. */
function settlementIndex(katottg: readonly CodeRow[]): Map<string, Candidate[]> {
  const raions = raionNames(katottg)
  const index = new Map<string, Candidate[]>()
  for (const r of katottg) {
    if (r.level !== '4' || r.category === CITY_DISTRICT) continue
    const raion = raions.get(r.code.slice(0, 6))
    if (!raion) continue
    const key = `${r.code.slice(2, 4)}|${nameKey(r.name)}`
    const list = index.get(key)
    if (list) list.push({ raion, category: r.category })
    else index.set(key, [{ raion, category: r.category }])
  }
  return index
}

/** A city of oblast significance has `1` as its third digit, zeros at the end and often no category. */
function isCity(r: CodeRow): boolean {
  if (r.category === CITY) return true
  return r.level === '2' && r.category === '' && r.code[2] === '1' && r.code.endsWith('00000')
}

function isSettlement(r: CodeRow): boolean {
  if (isCity(r)) return true
  if (r.category === 'С' || r.category === 'Щ' || r.category === 'Т') return true
  return r.level === '4' && r.category === ''
}

/**
 * City matches only a city, a rural settlement never does, so a renamed city cannot land on a namesake village. An empty
 * category (either side) is unknown and matches both.
 */
function sameKind(koatuu: CodeRow, candidate: Candidate): boolean {
  if (candidate.category === '') return true
  if (isCity(koatuu)) return candidate.category === CITY
  return koatuu.category === '' || candidate.category !== CITY
}

/** For a city, entries marked as a city win over namesakes with an unknown category. */
function candidatesFor(r: CodeRow, named: Candidate[]): Candidate[] {
  const same = named.filter(c => sameKind(r, c))
  const cities = isCity(r) ? same.filter(c => c.category === CITY) : []
  return cities.length > 0 ? cities : same
}

export function buildCrosswalk(koatuu: readonly CodeRow[], katottg: readonly CodeRow[]): Map<string, Resolution> {
  const index = settlementIndex(katottg)
  const out = new Map<string, Resolution>()
  const repeated: { code: string; raions: Set<string> }[] = []
  /** Old raion (first five digits) → new raion → number of settlements matched by a unique name. */
  const votes = new Map<string, Map<string, number>>()
  const districts: string[] = []

  for (const r of koatuu) {
    const prefix = r.code.slice(0, 2)
    const oblast = OBLASTS[prefix]
    if (!oblast) continue
    if (WHOLE_CITIES.has(prefix)) {
      out.set(r.code, { oblast, raion: oblast, method: 'city' })
      continue
    }
    if (r.category === CITY_DISTRICT) {
      districts.push(r.code)
      continue
    }
    if (!isSettlement(r)) {
      out.set(r.code, { method: null, reason: 'not-settlement' })
      continue
    }
    const candidates = candidatesFor(r, index.get(`${prefix}|${nameKey(r.name)}`) ?? [])
    const raions = new Set(candidates.map(c => c.raion))
    const [only] = raions
    if (!only) {
      out.set(r.code, { method: null, reason: 'no-name' })
    } else if (raions.size === 1) {
      out.set(r.code, { oblast, raion: only, method: 'name' })
      const old = r.code.slice(0, 5)
      const tally = votes.get(old) ?? new Map<string, number>()
      tally.set(only, (tally.get(only) ?? 0) + 1)
      votes.set(old, tally)
    } else {
      repeated.push({ code: r.code, raions })
    }
  }

  for (const { code, raions } of repeated) {
    const [first, second] = [...(votes.get(code.slice(0, 5)) ?? [])].sort((a, b) => b[1] - a[1])
    const winner = first && first[1] !== second?.[1] ? first[0] : null
    const oblast = OBLASTS[code.slice(0, 2)]
    if (winner && oblast && raions.has(winner)) out.set(code, { oblast, raion: winner, method: 'old-raion' })
    else out.set(code, { method: null, reason: 'ambiguous' })
  }

  for (const code of districts) {
    const city = out.get(`${code.slice(0, 5)}00000`)
    if (city?.method) out.set(code, { ...city, method: 'city-district' })
    else out.set(code, { method: null, reason: city?.reason ?? 'not-settlement' })
  }

  return out
}

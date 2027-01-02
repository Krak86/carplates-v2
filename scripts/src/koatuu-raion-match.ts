/**
 * Pure part of the KOATUU (old settlement code) → 2020 raion crosswalk. The source has both code lists but no mapping,
 * so settlements are matched by name inside an oblast. A repeated name, or a renamed village that landed on a namesake,
 * is decided by the other settlements of its village council. Anything not certain is unresolved, never guessed.
 */
import { HAND_LIST } from './koatuu-raion-hand-list.js'

export type CodeRow = { code: string; name: string; level: string; category: string }

export type Raion = { oblast: string; raion: string }

export type Method = 'name' | 'village-council' | 'old-raion' | 'city' | 'city-district' | 'hand-list'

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
    // The source marks hundreds of villages as city districts (`Р`), so the category cannot filter them out here. A
    // real district is named "… район" and matches no settlement.
    if (r.level !== '4') continue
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

/** New raion → number of settlements matched by a unique name. */
type Votes = Map<string, number>

function vote(votes: Map<string, Votes>, key: string, raion: string): void {
  const tally = votes.get(key) ?? new Map<string, number>()
  tally.set(raion, (tally.get(raion) ?? 0) + 1)
  votes.set(key, tally)
}

/** The raion with the most votes, unless two share the top. */
function leader(tally: Votes | undefined): string | null {
  const [first, second] = [...(tally ?? [])].sort((a, b) => b[1] - a[1])
  return first && first[1] !== second?.[1] ? first[0] : null
}

/**
 * The raion of at least two village-council neighbours that all agree. One neighbour, or a split council, is not enough
 * to move a settlement to a raion where its name does not occur. `own` is the settlement's own vote, left out.
 */
function agreed(tally: Votes | undefined, own?: string): string | null {
  const others = [...(tally ?? [])]
    .map(([raion, n]) => [raion, raion === own ? n - 1 : n] as const)
    .filter(t => t[1] > 0)
  const [first, second] = others
  return first && !second && first[1] >= 2 ? first[0] : null
}

export function buildCrosswalk(koatuu: readonly CodeRow[], katottg: readonly CodeRow[]): Map<string, Resolution> {
  const index = settlementIndex(katottg)
  const out = new Map<string, Resolution>()
  const repeated: { code: string; city: boolean; raions: Set<string> }[] = []
  const unique: { code: string; city: boolean; raion: string }[] = []
  /** Keyed by old raion (first five digits of the code). */
  const oldRaions = new Map<string, Votes>()
  /** Keyed by village council (first eight digits): its settlements went into one hromada, so into one raion. */
  const councils = new Map<string, Votes>()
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
    const listed = HAND_LIST[r.code]
    if (listed && nameKey(listed.was) === nameKey(r.name)) {
      out.set(r.code, { oblast, raion: listed.raion, method: 'hand-list' })
      continue
    }
    const candidates = candidatesFor(r, index.get(`${prefix}|${nameKey(r.name)}`) ?? [])
    const raions = new Set(candidates.map(c => c.raion))
    const [only] = raions
    if (!only) {
      out.set(r.code, { method: null, reason: 'no-name' })
    } else if (raions.size === 1) {
      out.set(r.code, { oblast, raion: only, method: 'name' })
      unique.push({ code: r.code, city: isCity(r), raion: only })
      vote(oldRaions, r.code.slice(0, 5), only)
      vote(councils, r.code.slice(0, 8), only)
    } else {
      repeated.push({ code: r.code, city: isCity(r), raions })
    }
  }

  // A unique name its council disagrees with is a renamed village that landed on a namesake.
  for (const { code, city, raion } of unique) {
    const council = city ? null : agreed(councils.get(code.slice(0, 8)), raion)
    const oblast = OBLASTS[code.slice(0, 2)]
    if (oblast && council && council !== raion) out.set(code, { oblast, raion: council, method: 'village-council' })
  }

  for (const { code, city, raions } of repeated) {
    const oblast = OBLASTS[code.slice(0, 2)]
    if (!oblast) continue
    const tally = councils.get(code.slice(0, 8))
    const near = leader(tally)
    const council = near && raions.has(near) ? near : city ? null : agreed(tally)
    const old = leader(oldRaions.get(code.slice(0, 5)))
    if (council) out.set(code, { oblast, raion: council, method: 'village-council' })
    else if (old && raions.has(old)) out.set(code, { oblast, raion: old, method: 'old-raion' })
    else out.set(code, { method: null, reason: 'ambiguous' })
  }

  for (const code of districts) {
    const city = out.get(`${code.slice(0, 5)}00000`)
    if (city?.method) out.set(code, { ...city, method: 'city-district' })
    else out.set(code, { method: null, reason: city?.reason ?? 'not-settlement' })
  }

  return out
}

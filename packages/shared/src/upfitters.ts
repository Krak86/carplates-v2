/**
 * Upfitter (converter) brands in the Ukrainian registry. A converter such as СКС (ТОВ «Спец-Ком-Сервіс») re-registers a
 * serial car under its own brand and WMI, with a model code that names the base car (`HI30-ПС` = Hyundai i30, `RDS-02РП` =
 * Renault Duster), so the base car's VIN, specs, photos and ratings are lost. No official list of these codes exists
 * (the SKS site lists categories only), so `UPFITTER_MODELS` is curated: every row is backed by the code shape, engine
 * size / weights in the registry, the VIN pattern or press (`evidence`). An unknown code stays unmapped (today's behaviour).
 * Pure and registry-agnostic: rows stay keyed by their raw brand/model; callers use the base to group, label or search.
 */

export const UPFITTER_IDS = ['sks', 'ap'] as const
export type UpfitterId = (typeof UPFITTER_IDS)[number]

export type Upfitter = {
  id: UpfitterId
  /** Registry brand words that name the upfitter (first word of `brand`, any case, Cyrillic look-alikes folded). */
  brandTokens: readonly string[]
  /** World manufacturer identifier its VINs start with. */
  vinWmi: string
  name: string
  site: string | null
}

export const UPFITTERS: readonly Upfitter[] = [
  { id: 'sks', brandTokens: ['СКС'], vinWmi: 'Y69SKS', name: 'Спец-Ком-Сервіс', site: 'https://s-k-s.com.ua/' },
  { id: 'ap', brandTokens: ['АП'], vinWmi: 'Y69APC', name: 'АП', site: null }
]

export const UPFITTER_EVIDENCES = ['vin', 'press', 'specs'] as const
export type UpfitterEvidence = (typeof UPFITTER_EVIDENCES)[number]

export type UpfitterBase = {
  /** Registry spelling of the base car, e.g. `HYUNDAI` + `I30`. */
  brand: string
  model: string
}

export type UpfitterModel = {
  upfitter: UpfitterId
  /** Head of the model code, before the first dash or purpose suffix (`HI30` of `HI30-ПС`). */
  code: string
  /** The code only needs to start with `code` (`INPR75` covers `INPR75-17АБ`); default is an exact head. */
  prefix?: true
  base: UpfitterBase
  evidence: UpfitterEvidence
}

const row = (
  upfitter: UpfitterId,
  code: string,
  brand: string,
  model: string,
  evidence: UpfitterEvidence,
  prefix?: true
): UpfitterModel => ({ upfitter, code, base: { brand, model }, evidence, ...(prefix ? { prefix } : {}) })

/**
 * Checked 2026-12-17 against the real registry (cc, own/total weight, power, body, years) and the SKS / press material.
 * Left out on purpose (no base proven): KIS, HDT, HDE, RMN, SK, FD*, FTF*, VWGL3, IVAT720, М4371, САП-*.
 */
export const UPFITTER_MODELS: readonly UpfitterModel[] = [
  // Passenger cars and crossovers
  row('sks', 'HI30', 'HYUNDAI', 'I30', 'specs'),
  row('sks', 'RDS', 'RENAULT', 'DUSTER', 'press'),
  row('sks', 'TAC', 'TOYOTA', 'COROLLA', 'press'),
  row('sks', 'TCL', 'TOYOTA', 'COROLLA', 'specs'),
  row('sks', 'TCM', 'TOYOTA', 'CAMRY', 'specs'),
  row('sks', 'MOU', 'MITSUBISHI', 'OUTLANDER', 'press'),
  row('sks', 'SKO', 'SKODA', 'OCTAVIA', 'press'),
  row('sks', 'SKQ', 'SKODA', 'KAROQ', 'vin'),
  row('sks', 'SKK', 'SKODA', 'KODIAQ', 'vin'),
  row('sks', 'PGO', 'PEUGEOT', '301', 'specs'),
  row('sks', 'SVT', 'SUZUKI', 'VITARA', 'specs'),
  row('sks', 'TR4', 'TOYOTA', 'RAV4', 'specs'),
  row('sks', 'TPR', 'TOYOTA', 'LAND CRUISER PRADO', 'specs'),
  row('sks', 'TLC78', 'TOYOTA', 'LAND CRUISER', 'specs'),
  row('sks', 'PG301', 'PEUGEOT', '301', 'specs'),
  row('sks', 'RLN', 'RENAULT', 'LOGAN', 'specs'),
  row('sks', 'RSD', 'RENAULT', 'SANDERO', 'specs'),
  row('sks', 'FTP', 'FIAT', 'TIPO', 'specs'),
  row('sks', 'REX', 'RENAULT', 'EXPRESS', 'specs'),
  row('sks', 'RDK', 'RENAULT', 'DOKKER', 'specs'),
  row('sks', 'HDST', 'HYUNDAI', 'STARIA', 'specs'),
  row('sks', 'HSTR', 'HYUNDAI', 'STARIA', 'specs'),
  // Pickups
  row('sks', 'ML200', 'MITSUBISHI', 'L200', 'specs'),
  row('sks', 'THX', 'TOYOTA', 'HILUX', 'specs'),
  row('sks', 'JT8', 'JAC', 'T8', 'specs'),
  row('sks', 'GWW7', 'GREAT WALL', 'WINGLE 7', 'specs'),
  row('sks', 'PGLT', 'PEUGEOT', 'LANDTREK', 'specs'),
  // Vans and buses
  row('sks', 'FT', 'FORD', 'TRANSIT', 'specs'),
  row('sks', 'FT1', 'FORD', 'TRANSIT', 'specs'),
  row('sks', 'FT2', 'FORD', 'TRANSIT', 'specs'),
  row('sks', 'FT3', 'FORD', 'TRANSIT', 'specs'),
  row('sks', 'FT5', 'FORD', 'TRANSIT', 'specs'),
  row('sks', 'VWT', 'VOLKSWAGEN', 'TRANSPORTER', 'specs'),
  row('sks', 'RMS', 'RENAULT', 'MASTER', 'specs', true),
  row('sks', 'RML', 'RENAULT', 'MASTER', 'specs', true),
  // Trucks
  row('sks', 'INPR', 'ISUZU', 'NPR75', 'specs', true),
  row('sks', 'INQR', 'ISUZU', 'NQR90', 'specs', true),
  row('sks', 'INPS', 'ISUZU', 'NPS75', 'specs', true),
  row('sks', 'ID70', 'IVECO', 'DAILY', 'specs'),
  row('sks', 'HEX8', 'HYUNDAI', 'EX8', 'press'),
  row('sks', 'MNTGL', 'MAN', 'TGL', 'specs', true),
  row('sks', 'MNTGM', 'MAN', 'TGM', 'specs', true),
  row('sks', 'MNTGS', 'MAN', 'TGS', 'specs', true),
  // АП
  row('ap', 'РДСАП', 'RENAULT', 'DUSTER', 'specs')
]

/** Cyrillic letters that look like a Latin one: registry codes mix them (`ТАС-ПС` for `TAC-ПС`). */
const LOOKALIKE: Readonly<Record<string, string>> = {
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  Х: 'X'
}

const normalize = (text: string): string =>
  text
    .toUpperCase()
    .replace(/[А-ЯІ]/g, ch => LOOKALIKE[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim()

/** Letters then digits at the start: the part of a code that names the base (`MNTGL10.190-02УК` -> `MNTGL10`). */
const HEAD = /^[A-ZА-ЯІ]+\d*/

const headOf = (text: string): string | null => HEAD.exec(normalize(text))?.[0] ?? null

const UPFITTER_BY_TOKEN: ReadonlyMap<string, Upfitter> = new Map(
  UPFITTERS.flatMap(u => u.brandTokens.map(t => [normalize(t), u] as const))
)

const EXACT = new Map<string, UpfitterModel>()
const PREFIXES: { key: string; model: UpfitterModel }[] = []
for (const m of UPFITTER_MODELS) {
  const key = headOf(m.code) ?? normalize(m.code)
  if (m.prefix) PREFIXES.push({ key, model: m })
  else EXACT.set(`${m.upfitter}|${key}`, m)
}
PREFIXES.sort((a, b) => b.key.length - a.key.length)

export type UpfitterMatch = {
  upfitter: Upfitter
  /** The normalised code head, e.g. `HI30`. */
  code: string
  base: UpfitterBase
  evidence: UpfitterEvidence
}

function matchHead(upfitter: Upfitter, head: string): UpfitterModel | null {
  const exact = EXACT.get(`${upfitter.id}|${head}`)
  if (exact) return exact
  return PREFIXES.find(p => p.model.upfitter === upfitter.id && head.startsWith(p.key))?.model ?? null
}

/**
 * The upfitter and base car behind a registry brand/model, or null when the brand is not a known upfitter or the code is not
 * in `UPFITTER_MODELS`. The code is read from the model; when the model has none (some rows keep it in the brand text,
 * `СКС  MOU-04MП`), from the brand after the upfitter word. Case and Cyrillic look-alikes do not matter.
 */
export function upfitterBase(brand: string | null | undefined, model: string | null | undefined): UpfitterMatch | null {
  if (!brand) return null
  const [first = '', ...rest] = normalize(brand).split(' ')
  const upfitter = UPFITTER_BY_TOKEN.get(first)
  if (!upfitter) return null
  for (const text of [model ?? '', rest.join(' ')]) {
    const head = text ? headOf(text) : null
    const hit = head ? matchHead(upfitter, head) : null
    if (hit && head) return { upfitter, code: head, base: hit.base, evidence: hit.evidence }
  }
  return null
}

/**
 * The brand/model to use for model-level data (specs, photos, recalls, ratings): the base car of a known upfitter code,
 * else the raw pair. Registry-keyed data (owner type, theft, ownership) keeps the raw pair.
 */
export function specIdentity(brand: string, model: string): UpfitterBase {
  return upfitterBase(brand, model)?.base ?? { brand, model }
}

/**
 * Family names that Ukrainian bus makers give to models the registry knows only by a code (`БАЗ А079.14` is an «Еталон»).
 * Curated: every row is backed by `evidence`, and an unknown code gets no name. Display only: rows stay keyed by their
 * raw brand/model.
 */

import { normalize } from './registryCode.js'

/** `wiki`: the Wikipedia article intro names it. `catalogue`: the category the maker's bus catalogue lists it under. */
export type ModelNicknameEvidence = 'wiki' | 'catalogue'

type ModelNicknameRow = {
  /** Registry brand words (first word of `brand`, any case, Cyrillic look-alikes folded). */
  brandTokens: readonly string[]
  /** Start of the model code; dots, dashes and spaces do not matter (`А081.10` is `А08110`). */
  codePrefix: string
  name: string
  evidence: ModelNicknameEvidence
}

const MODEL_NICKNAMES = [
  { brandTokens: ['БАЗ'], codePrefix: 'А079', name: 'Еталон', evidence: 'wiki' },
  { brandTokens: ['БАЗ'], codePrefix: '2215', name: 'Дельфін', evidence: 'wiki' },
  { brandTokens: ['БАЗ'], codePrefix: 'А08110', name: 'Волошка', evidence: 'wiki' },
  { brandTokens: ['БАЗ'], codePrefix: 'А111', name: 'Еталон', evidence: 'catalogue' },
  { brandTokens: ['БАЗ'], codePrefix: 'А148', name: 'Еталон', evidence: 'catalogue' },
  { brandTokens: ['ЕТАЛОН'], codePrefix: 'А081', name: 'Еталон', evidence: 'catalogue' }
] as const satisfies readonly ModelNicknameRow[]

const codeKey = (text: string): string => normalize(text).replace(/[ .-]/g, '')

const ROWS = MODEL_NICKNAMES.map(row => ({
  brands: new Set<string>(row.brandTokens.map(normalize)),
  code: codeKey(row.codePrefix),
  name: row.name
}))

/**
 * The family name behind a registry brand/model, or null. The code is read from the model; when the model has none, from
 * the brand after its first word (`БАЗ  А079.14`).
 */
export function modelNickname(brand: string | null | undefined, model: string | null | undefined): string | null {
  if (!brand) return null
  const [first = '', ...rest] = normalize(brand).split(' ')
  const rows = ROWS.filter(row => row.brands.has(first))
  for (const text of [model ?? '', rest.join(' ')]) {
    const code = codeKey(text)
    const hit = rows.find(row => code.startsWith(row.code))
    if (hit) return hit.name
  }
  return null
}

/** The name to show beside brand/model: null also when it only repeats the first brand word (an ЕТАЛОН vehicle). */
export function shownModelNickname(brand: string | null | undefined, model: string | null | undefined): string | null {
  const name = modelNickname(brand, model)
  return name && normalize(brand ?? '').split(' ')[0] !== normalize(name) ? name : null
}

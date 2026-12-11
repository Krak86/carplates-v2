import { useEffect, useState } from 'react'

import {
  catKey,
  clampStyle,
  defaultFields,
  isHidden,
  hideKey,
  randomFields,
  randomizeField,
  setBilingual,
  toggleCategory
} from './helpers'
import { loadStored, saveStored } from './storage'
import { DEFAULT_STYLE, DOC_KINDS, type CardStyle, type Category, type DocKind, type Fields } from './types'

type CardsByDoc = Record<DocKind, Fields>

function initialFields(): CardsByDoc {
  const stored = loadStored().fields
  return Object.fromEntries(DOC_KINDS.map(doc => [doc, stored[doc] ?? defaultFields(doc)])) as CardsByDoc
}

/** The editor state of /fun-cards: the text of every document, the look, and the actions on them. */
export function useFunCardActions(doc: DocKind | null, preselect: Category | undefined) {
  const [style, setStyleState] = useState<CardStyle>(() => loadStored().style ?? DEFAULT_STYLE)
  const [cards, setCards] = useState<CardsByDoc>(() => {
    const fields = initialFields()
    return preselect && !fields.licence[catKey(preselect)]
      ? { ...fields, licence: toggleCategory(fields.licence, preselect) }
      : fields
  })

  // localStorage is an external system; the effect only writes to it.
  useEffect(() => {
    saveStored(style, cards)
  }, [style, cards])

  const fields: Fields = doc ? cards[doc] : {}

  function update(change: (current: Fields) => Fields): void {
    if (!doc) return
    setCards(prev => ({ ...prev, [doc]: change(prev[doc]) }))
  }

  return {
    style,
    fields,
    setStyle: (patch: Partial<CardStyle>): void => setStyleState(prev => clampStyle({ ...prev, ...patch })),
    setField: (key: string, value: string): void => update(current => ({ ...current, [key]: value })),
    setBilingualField: (key: string, side: 'cyr' | 'lat', value: string): void =>
      update(current => setBilingual(current, key, side, value)),
    randomizeField: (key: string): void => update(current => randomizeField(current, key)),
    randomizeAll: (): void =>
      update(current => {
        // Hidden flags and ticked categories are choices, not data: keep them across a re-roll.
        const next = randomFields(doc ?? 'licence')
        for (const [k, v] of Object.entries(current))
          if (k.startsWith('hide.') || (k.startsWith('cat.') && doc === 'licence')) next[k] = v
        return next
      }),
    toggleHidden: (key: string): void =>
      update(current => {
        const next = { ...current }
        if (isHidden(current, key)) delete next[hideKey(key)]
        else next[hideKey(key)] = '1'
        return next
      }),
    toggleCategory: (cat: Category): void => update(current => toggleCategory(current, cat)),
    setCategoryDate: (cat: Category, value: string): void => update(current => ({ ...current, [catKey(cat)]: value })),
    /** Merges a partial field set into a document (the lookup prefill), keeping what is already there elsewhere. */
    merge: (target: DocKind, patch: Fields): void =>
      setCards(prev => ({ ...prev, [target]: { ...prev[target], ...patch } }))
  }
}

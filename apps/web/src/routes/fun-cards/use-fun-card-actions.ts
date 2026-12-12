import { useEffect, useState } from 'react'

import { useSession } from '@/components/auth/use-session'
import { useSettingsStore } from '@/store/settings-store'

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
import { cardsSignature, fromSyncCards, toSyncCards, type CardsByDoc } from './sync'
import { DEFAULT_STYLE, DOC_KINDS, type CardStyle, type Category, type DocKind, type Fields } from './types'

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

  // Signed in: the account copy follows the editor (text + look, never the photo). A guest copy stays in localStorage.
  const { user } = useSession()
  const ownerId = useSettingsStore(s => s.ownerId)
  const accountCards = useSettingsStore(s => s.settings.funCards)
  const setAccountCards = useSettingsStore(s => s.setFunCards)
  const ready = !!user && ownerId === user.id
  const accountSig = cardsSignature(accountCards)
  const [seenSig, setSeenSig] = useState('')
  const [edited, setEdited] = useState(false)

  // Derived during render: a changed account copy (sign-in, pull from another device) replaces the local text.
  if (ready && accountSig !== seenSig) {
    setSeenSig(accountSig)
    if (accountCards && accountSig !== cardsSignature(toSyncCards(style, cards))) {
      const synced = fromSyncCards(accountCards)
      if (synced.style) setStyleState(synced.style)
      setCards(prev => ({ ...prev, ...synced.fields }))
    }
  }

  // Only a user's own edit is pushed: signing in must not overwrite the account copy with this device's defaults.
  useEffect(() => {
    if (!ready || !edited) return
    const next = toSyncCards(style, cards)
    if (cardsSignature(next) !== accountSig) setAccountCards(next)
  }, [ready, edited, style, cards, accountSig, setAccountCards])

  // localStorage is an external system; the effect only writes to it.
  useEffect(() => {
    saveStored(style, cards)
  }, [style, cards])

  const fields: Fields = doc ? cards[doc] : {}

  function update(change: (current: Fields) => Fields): void {
    if (!doc) return
    setEdited(true)
    setCards(prev => ({ ...prev, [doc]: change(prev[doc]) }))
  }

  return {
    style,
    fields,
    /** True while edits also go to the signed-in account (the photo never does). */
    synced: ready,
    setStyle: (patch: Partial<CardStyle>): void => {
      setEdited(true)
      setStyleState(prev => clampStyle({ ...prev, ...patch }))
    },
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
    /** A share link replaces the look and the text of one document. Not an edit: nothing is pushed to the account. */
    applyShared: (target: DocKind, shared: { style: CardStyle; fields: Fields }): void => {
      setStyleState(shared.style)
      setCards(prev => ({ ...prev, [target]: shared.fields }))
    },
    merge: (target: DocKind, patch: Fields): void => {
      setEdited(true)
      setCards(prev => ({ ...prev, [target]: { ...prev[target], ...patch } }))
    }
  }
}

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { AdminVectorMiss, AdminVectorMissesResponse, TriageLabel } from '@carplates/shared'

import { putAdminMissLabels, putAdminMissPromote } from '@/lib/api'
import { adminVectorMissesQuery } from '@/lib/queries'
import { applyParams } from '@/routes/admin/logs/helpers'
import { announce } from '@/store/announcer-store'
import {
  advanceIndex,
  applyLabels,
  canPromote,
  DEFAULT_MISS_FILTER,
  labelForKey,
  missKey,
  moveIndex,
  parseMissFilters,
  planLabel,
  pushUndo,
  rangeKeys,
  targetRows,
  type LabelItem,
  type MissKey,
  type UndoEntry
} from './triage'

type Props = {
  /** A row was opened (Enter / click): rerun its text in the search above. */
  onOpen: (miss: AdminVectorMiss) => void
}

/** Keyboard-first triage of `app.search_misses`: focus, selection, optimistic labels, undo and promotion. */
export function useMissTriageActions({ onOpen }: Props) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseMissFilters(searchParams)
  const query = adminVectorMissesQuery(filters)
  const misses = useQuery(query)
  const rows = misses.data?.misses ?? []

  const [focusAt, setFocusAt] = useState(0)
  const [anchor, setAnchor] = useState(0)
  const [selected, setSelected] = useState<ReadonlySet<MissKey>>(new Set())
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([])
  const [promotingKey, setPromotingKey] = useState<MissKey | null>(null)
  const [failed, setFailed] = useState(false)

  const focus = moveIndex(focusAt, 0, rows.length)
  const focused = rows[focus]
  const promoting = rows.find(row => missKey(row) === promotingKey) ?? null

  const patchCache = (fn: (current: AdminVectorMiss[]) => AdminVectorMiss[]): void => {
    queryClient.setQueryData<AdminVectorMissesResponse>(query.queryKey, old => (old ? { misses: fn(old.misses) } : old))
  }

  /** Optimistic: the rows stay in the list (no jump), a failed call is rolled back with the inverse items. */
  const send = async (items: LabelItem[], inverse: LabelItem[]): Promise<boolean> => {
    patchCache(current => applyLabels(current, items))
    setFailed(false)
    try {
      await putAdminMissLabels({ items })
      return true
    } catch {
      patchCache(current => applyLabels(current, inverse))
      setFailed(true)
      return false
    }
  }

  const label = async (value: TriageLabel | null): Promise<void> => {
    const plan = planLabel(targetRows(rows, selected, focus), value)
    if (!plan) return
    const bulk = selected.size > 0
    if (await send(plan.items, plan.undo.items)) {
      setUndoStack(stack => pushUndo(stack, plan.undo))
      announce(t('admin.vectors.triage.labelled', { n: plan.items.length }))
    }
    setSelected(new Set())
    if (!bulk) {
      const next = advanceIndex(rows, focus)
      setFocusAt(next)
      setAnchor(next)
    }
  }

  const undo = async (): Promise<void> => {
    const entry = undoStack.at(-1)
    if (!entry) return
    const current = new Map(rows.map(row => [missKey(row), row.triageLabel ?? null]))
    const inverse = entry.items.map(item => ({ ...item, label: current.get(missKey(item)) ?? null }))
    setUndoStack(stack => stack.slice(0, -1))
    if (await send(entry.items, inverse)) announce(t('admin.vectors.triage.undone', { n: entry.items.length }))
  }

  const promote = async (expect: string | null): Promise<void> => {
    if (!promoting) return
    try {
      await putAdminMissPromote({ queryNorm: promoting.queryNorm, lang: promoting.lang, expect })
      const now = new Date().toISOString()
      patchCache(current =>
        current.map(row =>
          missKey(row) === missKey(promoting)
            ? { ...row, promotedAt: expect === null ? null : now, promoteExpect: expect }
            : row
        )
      )
      setFailed(false)
      announce(t(expect === null ? 'admin.vectors.triage.unpromoted' : 'admin.vectors.triage.promoted'))
      setPromotingKey(null)
    } catch {
      setFailed(true)
    }
  }

  const moveTo = (index: number, extend: boolean): void => {
    const next = moveIndex(index, 0, rows.length)
    setFocusAt(next)
    if (extend) setSelected(new Set(rangeKeys(rows, anchor, next)))
    else {
      setAnchor(next)
      if (selected.size > 0) setSelected(new Set())
    }
  }

  const toggle = (key: MissKey, index: number): void => {
    setAnchor(index)
    setFocusAt(index)
    setSelected(current => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  /** One handler on the grid. Typing inside a form control (filters, the promote field) is left alone. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const target = event.target as HTMLElement
    if (target.closest('input, select, textarea')) return
    const { key } = event
    if (event.ctrlKey || event.metaKey) {
      if (key.toLowerCase() === 'z') void undo()
      else if (key.toLowerCase() === 'a') setSelected(new Set(rows.map(missKey)))
      else return
      event.preventDefault()
      return
    }
    if (event.altKey) return
    const handled = ((): boolean => {
      if (key === 'ArrowDown' || key === 'j') moveTo(focus + 1, event.shiftKey)
      else if (key === 'ArrowUp' || key === 'k') moveTo(focus - 1, event.shiftKey)
      else if (key === 'Home') moveTo(0, event.shiftKey)
      else if (key === 'End') moveTo(rows.length - 1, event.shiftKey)
      else if (key === ' ' && focused) toggle(missKey(focused), focus)
      else if (key === 'Escape' && selected.size > 0) setSelected(new Set())
      else if (key === 'Enter' && focused && !target.closest('button')) onOpen(focused)
      else if (key === 'p' && focused && canPromote(focused)) setPromotingKey(missKey(focused))
      else if (key === 'Backspace') void label(null)
      else if (labelForKey(key) !== undefined) void label(labelForKey(key) ?? null)
      else return false
      return true
    })()
    if (handled) event.preventDefault()
  }

  const update = (patch: Record<string, string | undefined>): void => {
    setSearchParams(current => applyParams(current, patch), { replace: true })
    setFocusAt(0)
    setAnchor(0)
    setSelected(new Set())
  }

  return {
    filters,
    misses,
    rows,
    focus,
    selected,
    promoting,
    failed,
    canUndo: undoStack.length > 0,
    undo,
    label,
    promote,
    cancelPromote: (): void => setPromotingKey(null),
    startPromote: (miss: AdminVectorMiss): void => setPromotingKey(missKey(miss)),
    focusRow: (index: number): void => {
      setFocusAt(index)
      setAnchor(index)
    },
    toggle,
    onKeyDown,
    setLabelFilter: (value: string): void => update({ mlabel: value === DEFAULT_MISS_FILTER ? undefined : value }),
    setLangFilter: (value: string): void => update({ mlang: value || undefined }),
    setMinHits: (value: string): void => update({ mhits: Number(value) > 1 ? value : undefined }),
    setSort: (value: string): void => update({ msort: value === 'seen' ? undefined : value })
  }
}

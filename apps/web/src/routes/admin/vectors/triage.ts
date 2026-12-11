import { GOLDEN_EXPECT_MISS, MISS_FILTER_LABELS, MISS_SORTS, PROMOTABLE_LABELS, TRIAGE_LABELS } from '@carplates/shared'
import type {
  AdminMissLabelsRequest,
  AdminVectorMiss,
  AdminVectorMissesQuery,
  MissSort,
  SemanticLang,
  TriageLabel
} from '@carplates/shared'
import { z } from 'zod'

/** Pure logic of the miss triage queue (B3a): keys, focus, selection, label patches and the undo stack. */

export type MissKey = string
export type LabelItem = AdminMissLabelsRequest['items'][number]
/** What one action changed: the previous label per row, which is exactly what undo sends back. */
export type UndoEntry = { items: LabelItem[] }

export const UNDO_LIMIT = 50

export const missKey = (miss: Pick<AdminVectorMiss, 'lang' | 'queryNorm'>): MissKey => `${miss.lang}|${miss.queryNorm}`

/** Digit keys 1-5 pick the label at that position of `TRIAGE_LABELS`; 0 clears. */
export function labelForKey(key: string): TriageLabel | null | undefined {
  if (key === '0') return null
  const index = Number(key) - 1
  return Number.isInteger(index) && index >= 0 ? TRIAGE_LABELS[index] : undefined
}

/** Clamped move of the focused row (a list that shrinks may leave the index past the end). */
export const moveIndex = (index: number, delta: number, length: number): number =>
  length === 0 ? 0 : Math.min(length - 1, Math.max(0, index + delta))

/** Rows from `anchor` to `focus` inclusive (Shift+arrow extends from the anchor). */
export function rangeKeys(rows: readonly AdminVectorMiss[], anchor: number, focus: number): MissKey[] {
  const [from, to] = anchor <= focus ? [anchor, focus] : [focus, anchor]
  return rows.slice(Math.max(0, from), to + 1).map(missKey)
}

/** Rows a label action applies to: the selection when there is one, else the focused row. Keeps list order. */
export function targetRows(
  rows: readonly AdminVectorMiss[],
  selected: ReadonlySet<MissKey>,
  focus: number
): AdminVectorMiss[] {
  if (selected.size > 0) return rows.filter(row => selected.has(missKey(row)))
  const row = rows[focus]
  return row ? [row] : []
}

/** The request for a label action and its undo entry. Rows that already carry the label are skipped (nothing to undo). */
export function planLabel(
  targets: readonly AdminVectorMiss[],
  label: TriageLabel | null
): { items: LabelItem[]; undo: UndoEntry } | null {
  const changed = targets.filter(row => (row.triageLabel ?? null) !== label)
  if (changed.length === 0) return null
  return {
    items: changed.map(row => ({ queryNorm: row.queryNorm, lang: row.lang, label })),
    undo: { items: changed.map(row => ({ queryNorm: row.queryNorm, lang: row.lang, label: row.triageLabel ?? null })) }
  }
}

/** Optimistic patch of the loaded rows. A label that cannot be promoted drops the export mark, like the API does. */
export function applyLabels(rows: readonly AdminVectorMiss[], items: readonly LabelItem[]): AdminVectorMiss[] {
  const byKey = new Map(items.map(item => [missKey(item), item.label]))
  return rows.map(row => {
    const label = byKey.get(missKey(row))
    if (label === undefined) return row
    const keep = label !== null && PROMOTABLE_LABELS.includes(label)
    return {
      ...row,
      triageLabel: label,
      ...(keep ? {} : { promotedAt: null, promoteExpect: null })
    }
  })
}

export const pushUndo = (stack: readonly UndoEntry[], entry: UndoEntry): UndoEntry[] =>
  [...stack, entry].slice(-UNDO_LIMIT)

/** Next row after `from` without a label (wraps nothing: stays on the last row), else simply the next row. */
export function advanceIndex(rows: readonly AdminVectorMiss[], from: number): number {
  const next = rows.findIndex((row, i) => i > from && !row.triageLabel)
  return next === -1 ? moveIndex(from, 1, rows.length) : next
}

export const canPromote = (miss: AdminVectorMiss): boolean =>
  !!miss.triageLabel && PROMOTABLE_LABELS.includes(miss.triageLabel)

/** Default "expect" of a promotion: an off-topic query must stay a miss, others default to the nearest document. */
export function defaultExpect(miss: AdminVectorMiss): string {
  if (miss.triageLabel === 'off_topic') return GOLDEN_EXPECT_MISS
  return miss.promoteExpect ?? miss.nearestDocId ?? ''
}

/** The label shown / filtered on, `unlabeled` for a row with none. */
export const DEFAULT_MISS_FILTER = 'unlabeled' as const

export type MissFilters = Required<Pick<AdminVectorMissesQuery, 'label' | 'minHits' | 'sort'>> & { lang?: SemanticLang }

/** URL params (`mlabel`, `mlang`, `mhits`, `msort`) are user-editable: validated, unknown values fall back. */
export function parseMissFilters(params: URLSearchParams): MissFilters {
  const label = z
    .enum(MISS_FILTER_LABELS)
    .catch(DEFAULT_MISS_FILTER)
    .parse(params.get('mlabel') ?? undefined)
  const lang = z.enum(['ua', 'ru', 'en']).safeParse(params.get('mlang'))
  const hits = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse(params.get('mhits') ?? undefined)
  const sort: MissSort = z
    .enum(MISS_SORTS)
    .catch('seen')
    .parse(params.get('msort') ?? undefined)
  return { label, lang: lang.success ? lang.data : undefined, minHits: hits, sort }
}

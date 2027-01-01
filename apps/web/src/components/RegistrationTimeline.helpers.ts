import type { CaRecallsResponse, NhtsaRecallsResponse, Registration, RdwRecallsResponse } from '@carplates/shared'

import { componentKey } from '@/components/NhtsaRecalls.helpers'
import { categoryKey } from '@/components/RdwRecalls.helpers'
import type { TimelineItem } from '@/components/Timeline'

/** A dated event to place among the registry actions: `day` is a full date or a month, null when the source has none. */
export type TimelineMarker = { day: string | null; item: TimelineItem }

export type TimelineRecall = {
  id: string
  market: 'NL' | 'US' | 'CA'
  /** ISO date the authority published / received the campaign. */
  date: string
  /** i18n key of the affected part; null = show `text` (the source's own wording) instead. */
  labelKey: string | null
  text: string | null
}

export type RecallGroup = { id: string; date: string; recalls: TimelineRecall[] }

type RecallSources = {
  rdw: RdwRecallsResponse | undefined
  nhtsa: NhtsaRecallsResponse | undefined
  ca: CaRecallsResponse | undefined
}

/** Up to this many campaigns each gets its own step; more are grouped by calendar year. */
export const UNGROUPED_RECALLS_MAX = 3

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/

/**
 * Dated campaigns of the three markets, newest first. Undated ones are left out. RDW campaigns carry no model year, so
 * those published more than a year before the car's model year are dropped: they predate the car.
 * `lang` is the API translation language (`uk` | `ru` | `en`).
 */
export function timelineRecalls(
  { rdw, nhtsa, ca }: RecallSources,
  carYear: number | null,
  lang: string
): TimelineRecall[] {
  const all: (Omit<TimelineRecall, 'date'> & { date: string | null })[] = [
    ...(rdw?.match?.recalls ?? [])
      .filter(r => !carYear || Number(r.publishedAt?.slice(0, 4)) >= carYear - 1)
      .map(r => {
        // The translated defect tells campaigns apart; the category repeats, but beats RDW's Dutch.
        const translated = r.translations?.[lang]?.defect
        return {
          id: `NL-${r.code}`,
          market: 'NL' as const,
          date: r.publishedAt,
          labelKey: !translated && r.category ? categoryKey(r.category) : null,
          text: translated ?? r.defect ?? r.category
        }
      }),
    ...(nhtsa?.recalls ?? []).map(r => ({
      id: `US-${r.code}`,
      market: 'US' as const,
      date: r.publishedAt,
      labelKey: r.component ? componentKey(r.component) : null,
      text: r.component
    })),
    ...(ca?.match?.recalls ?? []).map(r => ({
      id: `CA-${r.code}`,
      market: 'CA' as const,
      date: r.publishedAt,
      labelKey: null,
      text: r.system
    }))
  ]

  return all
    .flatMap(r => (r.date && ISO_DATE.test(r.date) ? [{ ...r, date: r.date }] : []))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** Timeline steps for campaigns sorted newest first: one each while few, else one per calendar year (dated by its newest). */
export function groupRecalls(recalls: readonly TimelineRecall[]): RecallGroup[] {
  const groups = new Map<string, RecallGroup>()
  for (const recall of recalls) {
    const id = recalls.length > UNGROUPED_RECALLS_MAX ? recall.date.slice(0, 4) : recall.id
    const group = groups.get(id)
    if (group) group.recalls.push(recall)
    else groups.set(id, { id, date: recall.date, recalls: [recall] })
  }
  return [...groups.values()]
}

/** Where a dated marker goes in a newest-first list: above the first action registered on or before `day`. */
function insertIndex(actions: readonly Registration[], day: string | null): number {
  const at = actions.findIndex(a => !!a.dReg && !!day && a.dReg.slice(0, day.length) <= day)
  return at === -1 ? actions.length : at
}

/**
 * Puts the markers among the action items (`items[i]` renders `actions[i]`, newest first). Markers that fall between the
 * same two actions are ordered newest first too; undated ones go to the end.
 */
export function mergeMarkers(
  actions: readonly Registration[],
  items: readonly TimelineItem[],
  markers: readonly TimelineMarker[]
): TimelineItem[] {
  const merged = [...items]
  ;[...markers]
    .sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))
    .forEach((m, i) => {
      merged.splice(insertIndex(actions, m.day) + i, 0, m.item)
    })
  return merged
}

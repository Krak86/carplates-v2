import type { AdminContainer } from '@carplates/shared'

import { CATALOG, catalogId, GROUPS } from './catalog'
import type { CatalogEntry, Group } from './catalog'

export type Status =
  'ok' | 'starting' | 'unhealthy' | 'restarting' | 'stopped' | 'missing' | 'idle' | 'onDemand' | 'localOnly' | 'noData'

/** The catalog id to open and scroll to (`?container=`), and the navigation that asked for it. */
export type Focus = { id: string; visit: string }

/** A table row: a live container, a catalog entry, or both. */
export type Row = {
  name: string
  entry: CatalogEntry | undefined
  container: AdminContainer | undefined
}

export const VIEWS = ['groups', 'added'] as const
export type View = (typeof VIEWS)[number]

export function statusOf({ entry, container: c }: Row): Status {
  if (!c) {
    if (entry?.where === 'local') return 'localOnly'
    return entry?.onDemand ? 'onDemand' : 'noData'
  }
  if (!c.expected) return 'idle'
  if (c.state === 'missing') return 'missing'
  if (c.state === 'restarting') return 'restarting'
  if (c.state !== 'running') return 'stopped'
  if (!c.ok) return 'unhealthy'
  return c.health === 'starting' ? 'starting' : 'ok'
}

/** Every container of the status file, plus the catalog images that have none. */
export function buildRows(containers: readonly AdminContainer[]): Row[] {
  const byId = new Map(CATALOG.map(e => [e.id, e]))
  const seen = new Set(containers.map(c => catalogId(c.service)))
  return [
    ...containers.map(c => ({ name: c.service, entry: byId.get(catalogId(c.service)), container: c })),
    ...CATALOG.filter(e => !seen.has(e.id)).map(e => ({ name: e.id, entry: e, container: undefined }))
  ]
}

/** Failing first, then running, then not in use, then images without a container. */
function rank({ container: c }: Row): number {
  if (!c) return 3
  if (!c.expected) return 2
  return c.ok ? 1 : 0
}

const byRank = (a: Row, b: Row): number => rank(a) - rank(b) || a.name.localeCompare(b.name)

export type Section = { group: Group | 'other' | null; rows: Row[] }

/** `groups`: one section per group, those with a failure first. `added`: one list, oldest first. */
export function sections(rows: readonly Row[], view: View): Section[] {
  if (view === 'added') {
    const added = (r: Row): string => r.entry?.added ?? '9999'
    return [
      { group: null, rows: [...rows].sort((a, b) => added(a).localeCompare(added(b)) || a.name.localeCompare(b.name)) }
    ]
  }
  return [...GROUPS, 'other' as const]
    .map(group => ({ group, rows: rows.filter(r => (r.entry?.group ?? 'other') === group).sort(byRank) }))
    .filter(s => s.rows.length > 0)
    .sort((a, b) => Number(rank(b.rows[0]!) === 0) - Number(rank(a.rows[0]!) === 0))
}

/** `ghcr.io/x/carsua-api:abc123@sha256:...` -> `abc123`, shortened for a full commit sha. */
export function imageTag(image: string): string {
  const name = (image.split('@')[0] ?? '').split('/').at(-1) ?? ''
  const tag = name.split(':')[1] ?? ''
  return /^[0-9a-f]{40}$/.test(tag) ? tag.slice(0, 8) : tag || '-'
}

export const shortId = (id: string): string => id.replace('sha256:', '').slice(0, 12)

export const formatMb = (bytes: number): string => `${Math.round(bytes / 1024 ** 2)} MB`

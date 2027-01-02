// Markdown of the `pnpm ai:check` result: the same text goes to the terminal and into the weekly GitHub issue.
import { createHash } from 'node:crypto'

import type { Row, Status } from './ai-check-upstream.js'

const ORDER: Record<Status, number> = { update: 0, unknown: 1, info: 2, current: 3 }
const LABEL: Record<Status, string> = { update: 'update', unknown: 'unknown', info: 'info', current: 'up to date' }

const cell = (text: string): string => text.replaceAll('|', '\\|').replace(/\s+/g, ' ')

/** Changes only when the set of available updates does: the workflow reopens a closed issue on that alone. */
export function fingerprint(rows: readonly Row[]): string {
  const updates = rows
    .filter(r => r.status === 'update')
    .map(r => `${r.name}=${r.latest}`)
    .sort()
  return createHash('sha256').update(updates.join('\n')).digest('hex').slice(0, 16)
}

export function renderReport(rows: readonly Row[], date: string): string {
  const count = (status: Status): number => rows.filter(r => r.status === status).length
  const sorted = [...rows].sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const lines = [
    `<!-- ai-check:${fingerprint(rows)} -->`,
    `AI model pins checked on ${date}: **${count('update')} update(s)**, ${count('unknown')} unknown, ${count('current')} up to date.`,
    'Report only: nothing is changed. "unknown" means the lookup failed, not that the pin is current.',
    '',
    '| Pin | Current | Latest | Status | Note |',
    '| --- | --- | --- | --- | --- |',
    ...sorted.map(r => `| ${[r.name, r.current, r.latest, LABEL[r.status], r.note ?? ''].map(cell).join(' | ')} |`)
  ]
  const changed = sorted.filter(r => r.changes?.length)
  if (changed.length > 0) {
    lines.push('', '## New revisions and sha256')
    for (const row of changed) lines.push('', `### ${row.name}`, '', '```', ...(row.changes ?? []), '```')
  }
  return `${lines.join('\n')}\n`
}

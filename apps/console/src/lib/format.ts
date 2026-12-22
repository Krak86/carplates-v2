/** `2026-12-22 14:05 UTC` for an ISO timestamp; `-` for a missing one; the raw text when it is not a date. */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '-'
  const time = Date.parse(value)
  if (Number.isNaN(time)) return value
  return `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

/** `2026-12-22` for an ISO date or timestamp; `-` for a missing one. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  const time = Date.parse(value)
  return Number.isNaN(time) ? value : new Date(time).toISOString().slice(0, 10)
}

/** Groups of three digits split by a plain space (`12 345`), `-` for null. Not `Intl`: the output must not depend on the host's ICU data. */
export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '-'
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** `45 s`, `3 min 5 s`, `1 h 2 min` between two ISO timestamps; `-` when either is missing, invalid or out of order. */
export function formatDuration(start: string | null | undefined, end: string | null | undefined): string {
  if (!start || !end) return '-'
  const seconds = Math.round((Date.parse(end) - Date.parse(start)) / 1000)
  if (!Number.isFinite(seconds) || seconds < 0) return '-'
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ${seconds % 60} s`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline'

/** Badge look for the status words of ingest runs (`running|ok|failed|timeout`) and job requests (`queued|running|done|failed`). */
export function statusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'ok':
    case 'done':
      return 'secondary'
    case 'failed':
    case 'timeout':
      return 'destructive'
    case 'running':
    case 'queued':
      return 'outline'
    default:
      return 'outline'
  }
}

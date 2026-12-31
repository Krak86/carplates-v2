import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminContainer, AdminContainers } from '@carplates/shared'

import Card from '@/components/ui/Card'
import { formatDuration } from '@/routes/admin/formatDuration'

/** The host script writes once a minute: older than this means the check itself has stopped. */
const STALE_MS = 3 * 60_000

type Status = 'ok' | 'starting' | 'unhealthy' | 'restarting' | 'stopped' | 'missing' | 'idle'

function statusOf(c: AdminContainer): Status {
  if (!c.expected) return 'idle'
  if (c.state === 'missing') return 'missing'
  if (c.state === 'restarting') return 'restarting'
  if (c.state !== 'running') return 'stopped'
  if (!c.ok) return 'unhealthy'
  return c.health === 'starting' ? 'starting' : 'ok'
}

const STATUS_CLASS: Record<Status, string> = {
  ok: 'text-green-700 dark:text-green-400',
  starting: 'text-amber-700 dark:text-amber-400',
  unhealthy: 'font-semibold text-red-600 dark:text-red-400',
  restarting: 'font-semibold text-red-600 dark:text-red-400',
  stopped: 'font-semibold text-red-600 dark:text-red-400',
  missing: 'font-semibold text-red-600 dark:text-red-400',
  idle: 'text-[var(--color-muted)]'
}

/** Failing first, containers that are not in use last. */
const rank = (c: AdminContainer): number => (!c.expected ? 2 : c.ok ? 1 : 0)

/** `ghcr.io/x/carsua-api:abc123@sha256:...` -> `abc123`, shortened for a full commit sha. */
function imageTag(image: string): string {
  const name = (image.split('@')[0] ?? '').split('/').at(-1) ?? ''
  const tag = name.split(':')[1] ?? ''
  return /^[0-9a-f]{40}$/.test(tag) ? tag.slice(0, 8) : tag || '-'
}

type Props = { containers: AdminContainers; now: number }

export default function ContainerList({ containers, now }: Props): ReactNode {
  const { t } = useTranslation()
  const rows = [...containers.services].sort((a, b) => rank(a) - rank(b) || a.service.localeCompare(b.service))
  const checkedAt = new Date(containers.checkedAt)

  return (
    <Card className="overflow-x-auto">
      <h2 className="mb-1 font-semibold">{t('admin.server.containers')}</h2>
      <p className="mb-3 text-xs text-[var(--color-muted)] tabular-nums">
        {t('admin.server.containersChecked', { time: checkedAt.toLocaleTimeString() })}
      </p>
      {now - checkedAt.getTime() > STALE_MS && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {t('admin.server.containersStale', { time: checkedAt.toLocaleString() })}
        </p>
      )}
      <table className="w-full text-left text-sm">
        <thead className="border-b border-[var(--color-border)] text-[var(--color-muted)]">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('admin.server.container')}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('admin.server.containerStatus')}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('admin.server.containerUptime')}
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">
              {t('admin.server.containerRestarts')}
            </th>
            <th scope="col" className="py-2 font-medium">
              {t('admin.server.containerVersion')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(c => {
            const status = statusOf(c)
            const uptime =
              c.state === 'running' && c.startedAt ? formatDuration((now - Date.parse(c.startedAt)) / 1000) : '-'
            return (
              <tr key={c.service} className="border-b border-[var(--color-border)] last:border-0">
                <th scope="row" className="py-2 pr-3 font-medium">
                  {c.service}
                </th>
                <td className={`py-2 pr-3 ${STATUS_CLASS[status]}`}>{t(`admin.server.containerState.${status}`)}</td>
                <td className="py-2 pr-3 tabular-nums">{uptime}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{c.restarts}</td>
                <td className="py-2 font-mono text-xs">{imageTag(c.image)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

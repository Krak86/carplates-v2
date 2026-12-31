import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'
import ContainerList from '@/routes/admin/containers/ContainerList'
import type { Focus } from '@/routes/admin/containers/helpers'
import { formatDuration } from '@/routes/admin/formatDuration'
import LineChart from '@/routes/admin/LineChart'
import Spinner from '@/components/ui/Spinner'
import { adminServerQuery } from '@/lib/queries'

const GB = 1024 ** 3

const formatGb = (bytes: number): string => `${(bytes / GB).toFixed(1)} GB`

type TileProps = { label: string; value: string; sub?: string; percent?: number | null; barHint?: string }

function Tile({ label, value, sub, percent, barHint }: TileProps): ReactNode {
  return (
    <Card>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-sm text-[var(--color-muted)]">{label}</div>
      {sub && <div className="text-xs text-[var(--color-muted)] tabular-nums">{sub}</div>}
      {percent != null && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--color-border)]">
            <div
              className="h-full bg-[var(--color-primary)]"
              style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            />
          </div>
          {barHint && <div className="mt-1 text-xs text-[var(--color-muted)]">{barHint}</div>}
        </>
      )}
    </Card>
  )
}

type Props = { focus?: Focus | null }

export default function AdminServerTab({ focus }: Props): ReactNode {
  const { t } = useTranslation()
  const server = useQuery(adminServerQuery())

  if (server.isPending) return <Spinner />
  if (server.isError) return <p className="text-red-600 dark:text-red-400">{t('result.error')}</p>

  const s = server.data
  const latest = s.samples.at(-1)
  const memPercent = latest ? (latest.memUsedBytes / s.memTotalBytes) * 100 : null
  const diskPercent = s.diskTotalBytes && s.diskUsedBytes ? (s.diskUsedBytes / s.diskTotalBytes) * 100 : null

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile
          label={t('admin.server.cpu')}
          value={latest ? `${latest.cpuPercent.toFixed(0)}%` : '-'}
          sub={t('admin.server.cpuSub', { cores: s.cpuCores, load: s.load[0].toFixed(2) })}
          percent={latest?.cpuPercent}
          barHint={t('admin.server.barHint.cpu')}
        />
        <Tile
          label={t('admin.server.memory')}
          value={latest ? formatGb(latest.memUsedBytes) : '-'}
          sub={`/ ${formatGb(s.memTotalBytes)}`}
          percent={memPercent}
          barHint={t('admin.server.barHint.memory')}
        />
        <Tile
          label={t('admin.server.disk')}
          value={s.diskUsedBytes != null ? formatGb(s.diskUsedBytes) : '-'}
          sub={s.diskTotalBytes != null ? `/ ${formatGb(s.diskTotalBytes)}` : undefined}
          percent={diskPercent}
          barHint={t('admin.server.barHint.disk')}
        />
        <Tile label={t('admin.server.users')} value={s.users.toLocaleString()} />
        <Tile label={t('admin.server.dbSize')} value={s.dbSizeBytes != null ? formatGb(s.dbSizeBytes) : '-'} />
        <Tile label={t('admin.server.dbConnections')} value={s.dbConnections?.toString() ?? '-'} />
        <Tile label={t('admin.server.uptime')} value={formatDuration(s.uptimeSeconds)} sub={s.platform} />
        <Tile
          label={t('admin.server.apiMemory')}
          value={latest ? `${(latest.processRssBytes / 1024 ** 2).toFixed(0)} MB` : '-'}
          sub={`${s.nodeVersion}, ${formatDuration(s.processUptimeSeconds)}`}
        />
        {s.market && (
          <Tile
            label={t('admin.server.market')}
            value={`${s.market.used} / ${s.market.limit}`}
            sub={t('admin.server.marketSub', { hits: s.market.cacheHits, ua: s.market.ua, eu: s.market.eu })}
            percent={s.market.limit > 0 ? (s.market.used / s.market.limit) * 100 : null}
            barHint={t('admin.server.barHint.market')}
          />
        )}
      </section>

      {s.samples.length < 2 ? (
        <p className="text-sm text-[var(--color-muted)]">{t('admin.server.collecting')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <LineChart
            title={t('admin.server.cpuChart')}
            points={s.samples.map(p => ({ at: p.at, value: p.cpuPercent }))}
            max={100}
            unit="%"
          />
          <LineChart
            title={t('admin.server.memChart')}
            points={s.samples.map(p => ({ at: p.at, value: p.memUsedBytes / GB }))}
            max={s.memTotalBytes / GB}
            unit="GB"
          />
        </div>
      )}

      <p className="text-xs text-[var(--color-muted)]">
        {s.cpuModel} · {t('admin.server.loadAvg')}: {s.load.map(l => l.toFixed(2)).join(' / ')}.{' '}
        {t('admin.server.resetNote')}
      </p>

      {s.containers && (
        <ContainerList key={focus?.visit} containers={s.containers} now={server.dataUpdatedAt} focus={focus?.id} />
      )}
    </div>
  )
}

import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import ExternalLink from '@/components/ExternalLink'
import { adminLinksQuery } from '@/lib/queries'
import { appsUsing } from './apps'
import { usedBy } from './catalog'
import { formatMb, shortId } from './helpers'
import type { Row } from './helpers'

type FieldProps = { label: string; children: ReactNode }

function Field({ label, children }: FieldProps): ReactNode {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="break-words tabular-nums">{children}</dd>
    </div>
  )
}

export default function ContainerDetails({ entry, container }: Row): ReactNode {
  const { t } = useTranslation()
  const links = useQuery(adminLinksQuery())
  const services = links.data?.links.filter(l => !!entry && l.images.includes(entry.id)) ?? []
  const d = container?.details
  const percent = d?.memoryPercent ? Number.parseFloat(d.memoryPercent) : null
  const list = (items: readonly string[]): string => items.join(', ') || '-'
  const date = (iso: string): string => new Date(iso).toLocaleString()

  return (
    <div className="space-y-3 pt-1 pb-3">
      {entry && (
        <>
          <p>{t(`admin.server.service.${entry.id}.what`)}</p>
          <p className="text-[var(--color-muted)]">{t(`admin.server.service.${entry.id}.why`)}</p>
        </>
      )}
      {d?.tagMoved && <p className="text-amber-700 dark:text-amber-400">{t('admin.server.detail.tagMoved')}</p>}
      {percent != null && !!d?.memLimitBytes && (
        <div className="max-w-xs">
          <p className="mb-1 text-xs text-[var(--color-muted)] tabular-nums">
            {t('admin.server.detail.memoryBar', { percent: d.memoryPercent, limit: formatMb(d.memLimitBytes) })}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-border)]">
            <div className="h-full bg-[var(--color-primary)]" style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-3">
        {entry && (
          <>
            <Field label={t('admin.server.detail.stack')}>{entry.stack}</Field>
            <Field label={t('admin.server.detail.where')}>{t(`admin.server.detail.whereValue.${entry.where}`)}</Field>
            <Field label={t('admin.server.detail.added')}>
              {entry.added} ({entry.commit})
            </Field>
            <Field label={t('admin.server.detail.talksTo')}>{list(entry.talksTo)}</Field>
            <Field label={t('admin.server.detail.usedBy')}>{list(usedBy(entry.id))}</Field>
            <Field label={t('admin.server.detail.apps')}>
              {list(appsUsing(entry.id).map(id => t(`admin.${id}Title`)))}
            </Field>
            <Field label={t('admin.server.detail.services')}>
              {!services.length && '-'}
              <ul>
                {services.map(service => (
                  <li key={service.href}>
                    <ExternalLink href={service.href} className="hover:underline">
                      {service.label}
                    </ExternalLink>
                  </li>
                ))}
              </ul>
            </Field>
          </>
        )}
        {container && (
          <Field label={t('admin.server.detail.image')}>
            <span className="font-mono text-xs break-all">{container.image || '-'}</span>
          </Field>
        )}
        {d?.imageId && (
          <Field label={t('admin.server.detail.imageId')}>
            <span className="font-mono text-xs">{shortId(d.imageId)}</span>
          </Field>
        )}
        {d?.imageCreatedAt && <Field label={t('admin.server.detail.imageCreated')}>{date(d.imageCreatedAt)}</Field>}
        {!!d?.imageSizeBytes && <Field label={t('admin.server.detail.imageSize')}>{formatMb(d.imageSizeBytes)}</Field>}
        {d?.createdAt && <Field label={t('admin.server.detail.created')}>{date(d.createdAt)}</Field>}
        {d?.cpu && <Field label={t('admin.server.detail.cpu')}>{d.cpu}</Field>}
        {d?.memory && (
          <Field label={t('admin.server.detail.memory')}>
            {d.memory}
            {!d.memLimitBytes && ` (${t('admin.server.detail.noLimit')})`}
          </Field>
        )}
        {!!d?.nanoCpus && <Field label={t('admin.server.detail.cpuLimit')}>{d.nanoCpus / 1e9}</Field>}
        {d?.network && <Field label={t('admin.server.detail.network')}>{d.network}</Field>}
        {d?.disk && <Field label={t('admin.server.detail.disk')}>{d.disk}</Field>}
        {d?.processes && <Field label={t('admin.server.detail.processes')}>{d.processes}</Field>}
        {d?.networks !== undefined && (
          <Field label={t('admin.server.detail.networks')}>{d.networks.trim() || '-'}</Field>
        )}
        {d?.ports !== undefined && <Field label={t('admin.server.detail.ports')}>{d.ports.trim() || '-'}</Field>}
        {d?.user !== undefined && <Field label={t('admin.server.detail.user')}>{d.user || 'root / image'}</Field>}
        {d?.readOnly !== undefined && (
          <Field label={t('admin.server.detail.readOnly')}>
            {t(d.readOnly ? 'admin.server.detail.yes' : 'admin.server.detail.no')}
          </Field>
        )}
        {container?.health && (
          <Field label={t('admin.server.detail.health')}>
            {container.health}
            {!!d?.healthFailures && ` (${d.healthFailures})`}
          </Field>
        )}
        {d?.exitCode !== undefined && container?.state !== 'running' && (
          <Field label={t('admin.server.detail.exitCode')}>{d.exitCode}</Field>
        )}
        {d?.oomKilled && <Field label={t('admin.server.detail.oomKilled')}>{t('admin.server.detail.yes')}</Field>}
      </dl>
    </div>
  )
}

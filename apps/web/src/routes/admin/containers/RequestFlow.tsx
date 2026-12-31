import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/cn'
import { CATALOG, ROUTES } from './catalog'
import { GROUP_COLOR } from './helpers'

const CHIP = 'rounded-md border px-2 py-1'

type NodeProps = { name: string; onSelect: (id: string) => void }

/** A catalog image is a button in its group's colour; anything else is a plain chip. */
function Node({ name, onSelect }: NodeProps): ReactNode {
  const entry = CATALOG.find(e => e.id === name)
  if (!entry) return <span className={cn(CHIP, 'border-[var(--color-border)]')}>{name}</span>

  return (
    <button
      type="button"
      onClick={() => onSelect(entry.id)}
      className={cn(CHIP, GROUP_COLOR[entry.group].chip, 'cursor-pointer hover:underline')}
    >
      {name}
    </button>
  )
}

function Arrow({ label }: { label?: string }): ReactNode {
  return (
    <span className="text-[var(--color-muted)]">
      {label && <span className="mr-1">{label}</span>}
      <span aria-hidden="true">→</span>
    </span>
  )
}

/** Browser -> Cloudflare -> (mTLS) -> Caddy -> one line per public address. */
export default function RequestFlow({ onSelect }: Pick<NodeProps, 'onSelect'>): ReactNode {
  const { t } = useTranslation()

  return (
    <figure className="mb-4 space-y-2 text-xs">
      <figcaption className="text-sm font-medium">{t('admin.server.flow')}</figcaption>
      <div className="flex flex-wrap items-center gap-2">
        <Node name={t('admin.server.flowBrowser')} onSelect={onSelect} />
        <Arrow label="HTTPS" />
        <Node name="Cloudflare" onSelect={onSelect} />
        <Arrow label="mTLS :443" />
        <Node name="caddy" onSelect={onSelect} />
      </div>
      <ul className="space-y-1.5 border-l border-[var(--color-border)] pl-3">
        {ROUTES.map(route => (
          <li key={route.from} className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{route.from}</span>
            {route.steps.map(step => {
              const names = typeof step === 'string' ? [step] : step
              return (
                <span key={names.join()} className="flex flex-wrap items-center gap-2">
                  <Arrow />
                  {names.map(name => (
                    <Node key={name} name={name} onSelect={onSelect} />
                  ))}
                </span>
              )
            })}
          </li>
        ))}
      </ul>
    </figure>
  )
}

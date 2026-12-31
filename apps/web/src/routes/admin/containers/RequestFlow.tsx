import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ROUTES } from './catalog'

function Node({ children }: { children: ReactNode }): ReactNode {
  return <span className="rounded-md border border-[var(--color-border)] px-2 py-1">{children}</span>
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
export default function RequestFlow(): ReactNode {
  const { t } = useTranslation()

  return (
    <figure className="mb-4 space-y-2 text-xs">
      <figcaption className="text-sm font-medium">{t('admin.server.flow')}</figcaption>
      <div className="flex flex-wrap items-center gap-2">
        <Node>{t('admin.server.flowBrowser')}</Node>
        <Arrow label="HTTPS" />
        <Node>Cloudflare</Node>
        <Arrow label="mTLS :443" />
        <Node>caddy</Node>
      </div>
      <ul className="space-y-1.5 border-l border-[var(--color-border)] pl-3">
        {ROUTES.map(route => (
          <li key={route.from} className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{route.from}</span>
            {route.steps.map(step => (
              <span key={step} className="flex items-center gap-2">
                <Arrow />
                <Node>{step}</Node>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </figure>
  )
}

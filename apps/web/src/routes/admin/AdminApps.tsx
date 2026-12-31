import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CMS_ADMIN_URL, CONSOLE_URL, LANDING_URL, WP_ADMIN_URL } from '@/lib/api'
import { cn } from '@/lib/cn'
import { ADMIN_APPS } from './containers/apps'
import type { AdminAppId } from './containers/apps'
import Chevron from './containers/Chevron'
import Collapse from './containers/Collapse'

const HREF: Record<AdminAppId, string> = {
  ng: '/admin-ng/',
  vue: '/admin-vue/',
  console: CONSOLE_URL,
  cms: CMS_ADMIN_URL,
  landing: LANDING_URL,
  wp: WP_ADMIN_URL,
  partners: '/partners'
}

type Props = { onShowImage: (image: string) => void }

/**
 * Plain anchors on purpose: /admin-ng/, /admin-vue/ and /partners are separate apps served by Caddy, not routes of this SPA.
 * The CMS is another host (Cloudflare Access asks for its own login on the first click); the landing (Cloudflare Pages), the console
 * (own sign-in) and the WordPress demo (Access, then its own login) are other hosts too.
 */
export default function AdminApps({ onShowImage }: Props): ReactNode {
  const { t } = useTranslation()
  const [openId, setOpenId] = useState<AdminAppId | null>(null)

  return (
    <div className="mb-4 grid grid-cols-1 items-start gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {ADMIN_APPS.map(app => {
        const open = openId === app.id
        const title = t(`admin.${app.id}Title`)
        return (
          <div
            key={app.id}
            className={cn(
              'rounded-xl border border-border bg-surface transition-colors hover:border-(--color-primary)',
              open && 'border-(--color-primary)'
            )}
          >
            <div className="flex items-stretch">
              <a href={HREF[app.id]} className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3 no-underline">
                {app.id === 'wp' ? (
                  // The WordPress mark is one dark grey colour: painted with the text colour so it shows on both themes.
                  <span
                    aria-hidden
                    className="size-8 shrink-0 bg-(--color-fg)"
                    style={{ maskImage: `url(${app.logo})`, maskSize: 'contain' }}
                  />
                ) : (
                  // The scheme makes a theme-aware SVG (Astro) follow the app theme, not the OS one.
                  <img
                    src={app.logo}
                    alt=""
                    width={32}
                    height={32}
                    className="size-8 shrink-0 object-contain scheme-light dark:scheme-dark"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{title}</span>
                  <span className="block truncate text-xs text-muted">{t(`admin.${app.id}Hint`)}</span>
                </span>
                <span
                  aria-hidden
                  className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary-text"
                >
                  →
                </span>
              </a>
              <button
                type="button"
                aria-label={t('admin.app.about', { name: title })}
                aria-expanded={open}
                aria-controls={`app-${app.id}`}
                onClick={() => setOpenId(open ? null : app.id)}
                className="flex cursor-pointer items-center border-l border-border px-3 text-muted hover:bg-primary/5"
              >
                <Chevron open={open} />
              </button>
            </div>
            <Collapse id={`app-${app.id}`} open={open}>
              <div className="space-y-2 border-t border-border px-4 py-3 text-sm">
                <p>{t(`admin.app.${app.id}.what`)}</p>
                <p className="text-muted">{t(`admin.app.${app.id}.why`)}</p>
                <p className="text-xs text-muted">
                  {app.stack} · {t(`admin.app.hosting.${app.hosting}`)}
                </p>
                <p className="text-xs text-muted">{t('admin.app.images')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {app.images.map(image => (
                    <button
                      key={image}
                      type="button"
                      onClick={() => onShowImage(image)}
                      className="cursor-pointer rounded-md border border-border px-2 py-0.5 font-mono text-xs hover:border-(--color-primary) hover:bg-primary/5"
                    >
                      {image}
                    </button>
                  ))}
                </div>
              </div>
            </Collapse>
          </div>
        )
      })}
    </div>
  )
}

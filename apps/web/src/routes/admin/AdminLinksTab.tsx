import { useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'
import Spinner from '@/components/ui/Spinner'
import type { Lang } from '@/i18n'
import { adminLinksQuery } from '@/lib/queries'
import Chevron from './containers/Chevron'
import Collapse from './containers/Collapse'

type Props = { onShowImage: (image: string) => void }

export default function AdminLinksTab({ onShowImage }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const links = useQuery(adminLinksQuery())
  const [openHref, setOpenHref] = useState<string | null>(null)
  const lang = i18n.language as Lang

  if (links.isPending) return <Spinner />
  if (links.isError) return <p className="text-red-600 dark:text-red-400">{t('result.error')}</p>

  return (
    <section>
      <p className="mb-3 text-[var(--color-muted)]">{t('admin.links.intro')}</p>

      <Card className="divide-y divide-[var(--color-border)] p-0">
        {links.data.links.map((link, index) => {
          const open = openHref === link.href
          const id = `link-${index}`
          return (
            <div key={link.href}>
              <div className="flex items-stretch">
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3 p-4 hover:bg-primary/5"
                >
                  <span aria-hidden>{link.icon}</span>
                  <span className="min-w-0 flex-1">{link.label}</span>
                  <span aria-hidden>↗</span>
                </a>
                <button
                  type="button"
                  aria-label={t('admin.app.about', { name: link.label })}
                  aria-expanded={open}
                  aria-controls={id}
                  onClick={() => setOpenHref(open ? null : link.href)}
                  className="flex cursor-pointer items-center border-l border-[var(--color-border)] px-3 text-[var(--color-muted)] hover:bg-primary/5"
                >
                  <Chevron open={open} />
                </button>
              </div>
              <Collapse id={id} open={open}>
                <div className="space-y-2 border-t border-[var(--color-border)] px-4 py-3 text-sm">
                  <p>{link.what[lang]}</p>
                  <p className="text-[var(--color-muted)]">{link.why[lang]}</p>
                  {!!link.images.length && (
                    <>
                      <p className="text-xs text-[var(--color-muted)]">{t('admin.app.images')}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {link.images.map(image => (
                          <button
                            key={image}
                            type="button"
                            onClick={() => onShowImage(image)}
                            className="cursor-pointer rounded-md border border-[var(--color-border)] px-2 py-0.5 font-mono text-xs hover:border-(--color-primary) hover:bg-primary/5"
                          >
                            {image}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </Collapse>
            </div>
          )
        })}
      </Card>
    </section>
  )
}

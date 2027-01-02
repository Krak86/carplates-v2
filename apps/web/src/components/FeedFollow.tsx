import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'

const STEPS = ['step1', 'step2', 'step3'] as const

/** How to follow the Atom feed (`/feed.xml`, one per language). Links point here (`/releases#feed`), not at the raw XML. */
export default function FeedFollow(): ReactNode {
  const { t, i18n } = useTranslation()
  const [copied, setCopied] = useState(false)

  const query = i18n.language === 'ru' || i18n.language === 'en' ? `?lang=${i18n.language}` : ''
  const url = `${window.location.origin}/feed.xml${query}`

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // No clipboard access: the address stays visible and selectable.
    }
  }

  return (
    <Card id="feed" className="mb-4 scroll-mt-20">
      <h2 className="mb-2 text-lg font-semibold">
        <span aria-hidden>📡</span> {t('releases.feed.title')}
      </h2>
      <p className="text-sm text-[var(--color-muted)]">{t('releases.feed.intro')}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="min-w-0 rounded-lg border border-[var(--color-border)] px-2 py-1 text-sm break-all select-all">
          {url}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rounded-lg bg-[var(--color-primary)] px-3 py-1 text-sm font-medium text-[var(--color-primary-fg)]"
        >
          {copied ? t('releases.feed.copied') : t('releases.feed.copy')}
        </button>
      </div>

      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        {STEPS.map(step => (
          <li key={step}>{t(`releases.feed.${step}`)}</li>
        ))}
      </ol>
    </Card>
  )
}

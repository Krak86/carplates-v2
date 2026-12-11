import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { copyToClipboard } from '@/lib/share-section'

type Props = {
  code: string
  /** Names what is copied, for the button label. */
  label: string
}

/** A pasteable snippet with a copy button. */
export default function CodeBlock({ code, label }: Props): ReactNode {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return (): void => clearTimeout(timer)
  }, [copied])

  async function handleCopy(): Promise<void> {
    if (await copyToClipboard(code)) setCopied(true)
  }

  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-lg bg-[var(--color-border)]/30 p-3 pr-20 text-xs">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={t('copy.button', { label })}
        className="absolute top-2 right-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs font-medium"
      >
        {copied ? t('copy.copied') : t('mcp.copy')}
      </button>
    </div>
  )
}

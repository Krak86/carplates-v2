import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { statCardFileName } from '@/components/stat-card/helpers'
import type { StatCardSpec } from '@/components/stat-card/helpers'
import { downloadBlob } from '@/lib/download'

type Props = { spec: StatCardSpec | null }

/** "Save as image": draws the shareable stat card on a canvas (lazy chunk) and downloads the PNG. Nothing leaves the device. */
export default function StatCardButton({ spec }: Props): ReactNode {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  if (!spec) return null

  const save = async (): Promise<void> => {
    try {
      const { renderStatCard } = await import('@/components/stat-card/draw')
      downloadBlob(await renderStatCard(spec), statCardFileName(spec))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void save()}
        className="rounded-full border border-[var(--color-border)] px-3 py-1 text-xs font-medium hover:bg-[var(--color-border)]/40"
      >
        🖼️ {t('statCard.save')}
      </button>
      {failed && <span className="ml-2 text-xs text-[var(--color-muted)]">{t('statCard.failed')}</span>}
    </div>
  )
}

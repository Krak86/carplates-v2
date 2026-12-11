import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'

type Props = {
  /** Exactly one of the two: the plate (preferred) or the VIN of the car on the card. */
  plate?: string | null
  vin?: string | null
}

const DOCS = ['licence', 'registration', 'policy'] as const
const PILL =
  'inline-flex items-center gap-1 px-2 py-0.5 transition-colors hover:text-[var(--color-primary)] focus-visible:outline-2'

/**
 * "Fun docs" chip: opens a tiny inline menu (licence / техпаспорт / policy) that links to `/fun-cards` with the car
 * prefilled. The prefill refetches the car, so the chip is hidden offline.
 */
export default function FunDocsChip({ plate, vin }: Props): ReactNode {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const [open, setOpen] = useState(false)
  const query = plate ? `plate=${encodeURIComponent(plate)}` : vin ? `vin=${encodeURIComponent(vin)}` : ''
  if (!online || !query) return null

  return (
    <span className="inline-flex animate-chip-in items-stretch overflow-hidden rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/20 text-xs text-[var(--color-fg)]">
      <button
        type="button"
        aria-expanded={open}
        title={t('funCards.chip.title')}
        onClick={() => setOpen(v => !v)}
        className={PILL}
      >
        <span aria-hidden>🪪</span>
        {t('funCards.chip.label')}
      </button>
      {open &&
        DOCS.map(doc => (
          <Link
            key={doc}
            viewTransition
            to={`/fun-cards?doc=${doc}&${query}`}
            className={`${PILL} border-l border-[var(--color-border)] text-[var(--color-primary)]`}
          >
            {t(`funCards.doc.${doc}`)}
          </Link>
        ))}
    </span>
  )
}

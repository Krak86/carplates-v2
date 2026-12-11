import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { GOLDEN_EXPECT_MAX_LENGTH } from '@carplates/shared'
import type { AdminVectorMiss } from '@carplates/shared'

import { defaultExpect } from './triage'

type Props = {
  miss: AdminVectorMiss
  onSave: (expect: string) => void
  onRemove: () => void
  onCancel: () => void
}

/** "Promote to golden set": the expected docId prefix (or `miss`). Saved in the DB, exported by `pnpm ai:golden:export`. */
export default function MissPromoteForm({ miss, onSave, onRemove, onCancel }: Props): ReactNode {
  const { t } = useTranslation()
  const [value, setValue] = useState(defaultExpect(miss))
  const trimmed = value.trim()
  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-lg border border-[var(--color-border)] p-2"
      onSubmit={e => {
        e.preventDefault()
        if (trimmed) onSave(trimmed)
      }}
    >
      <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs">
        {t('admin.vectors.triage.expectLabel', { q: miss.queryNorm })}
        <input
          autoFocus
          value={value}
          maxLength={GOLDEN_EXPECT_MAX_LENGTH}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') onCancel()
          }}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 font-mono text-sm"
        />
      </label>
      <button
        type="submit"
        disabled={!trimmed}
        className="rounded-lg border border-[var(--color-primary)] bg-primary/10 px-3 py-1 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-50"
      >
        {t('admin.vectors.triage.save')}
      </button>
      {miss.promotedAt && (
        <button
          type="button"
          onClick={onRemove}
          className="rounded-lg border border-[var(--color-border)] px-3 py-1 text-sm"
        >
          {t('admin.vectors.triage.unpromote')}
        </button>
      )}
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-[var(--color-border)] px-3 py-1 text-sm"
      >
        {t('admin.vectors.triage.cancel')}
      </button>
    </form>
  )
}

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { latKey, parseDate } from './helpers'
import { INPUT_CLASS } from './form-classes'
import type { FieldDef, Fields } from './types'

type Props = {
  def: FieldDef
  fields: Fields
  hidden: boolean
  onText: (key: string, value: string) => void
  onBilingual: (key: string, side: 'cyr' | 'lat', value: string) => void
  onRandom: (key: string) => void
  onToggleHidden: (key: string) => void
}

export default function FunCardFieldRow({
  def,
  fields,
  hidden,
  onText,
  onBilingual,
  onRandom,
  onToggleHidden
}: Props): ReactNode {
  const { t } = useTranslation()
  const label = t(`funCards.field.${def.key}`)
  const value = fields[def.key] ?? ''
  const invalidDate = def.type === 'date' && value !== '' && !parseDate(value)

  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
      <input
        type="checkbox"
        checked={!hidden}
        onChange={() => onToggleHidden(def.key)}
        aria-label={t('funCards.showField', { field: label })}
        title={t('funCards.showField', { field: label })}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={`fc-${def.key}`} className="text-xs text-[var(--color-muted)]">
          {label}
        </label>
        {def.type === 'bi' ? (
          <div className="grid grid-cols-2 gap-1.5">
            <input
              id={`fc-${def.key}`}
              lang="uk"
              value={value}
              maxLength={60}
              onChange={e => onBilingual(def.key, 'cyr', e.target.value)}
              className={INPUT_CLASS}
              aria-label={`${label} (${t('funCards.cyrillic')})`}
            />
            <input
              lang="en"
              value={fields[latKey(def.key)] ?? ''}
              maxLength={60}
              onChange={e => onBilingual(def.key, 'lat', e.target.value)}
              className={INPUT_CLASS}
              aria-label={`${label} (${t('funCards.latin')})`}
            />
          </div>
        ) : (
          <input
            id={`fc-${def.key}`}
            value={value}
            maxLength={60}
            inputMode={def.type === 'date' ? 'numeric' : undefined}
            placeholder={def.type === 'date' ? 'DD.MM.YYYY' : undefined}
            aria-invalid={invalidDate || undefined}
            onChange={e => onText(def.key, e.target.value)}
            className={INPUT_CLASS}
          />
        )}
      </div>
      <button
        type="button"
        onClick={() => onRandom(def.key)}
        aria-label={t('funCards.randomField', { field: label })}
        title={t('funCards.randomField', { field: label })}
        className="rounded-lg px-2 py-1 text-lg leading-none hover:bg-[var(--color-bg)]"
      >
        <span aria-hidden>🎲</span>
      </button>
    </div>
  )
}

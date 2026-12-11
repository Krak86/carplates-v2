import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { INPUT_CLASS } from './form-classes'
import {
  FINISHES,
  LABEL_LANGS,
  THEMES,
  WATERMARK_COLORS,
  WATERMARK_CORNERS,
  WATERMARK_OPACITY,
  WATERMARK_STYLES,
  type CardStyle,
  type DocKind
} from './types'

type Props = {
  doc: DocKind
  style: CardStyle
  onChange: (patch: Partial<CardStyle>) => void
}

type SelectProps<T extends string> = {
  id: string
  label: string
  value: T
  options: readonly T[]
  group: string
  onChange: (value: T) => void
}

function Select<T extends string>({ id, label, value, options, group, onChange }: SelectProps<T>): ReactNode {
  const { t } = useTranslation()
  return (
    <label className="flex flex-col gap-1 text-xs text-[var(--color-muted)]" htmlFor={id}>
      {label}
      <select id={id} value={value} onChange={e => onChange(e.target.value as T)} className={INPUT_CLASS}>
        {options.map(option => (
          <option key={option} value={option}>
            {t(`funCards.${group}.${String(option)}`)}
          </option>
        ))}
      </select>
    </label>
  )
}

type RangeProps = {
  id: string
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

function Range({ id, label, value, min, max, onChange }: RangeProps): ReactNode {
  return (
    <label className="flex flex-col gap-1 text-xs text-[var(--color-muted)]" htmlFor={id}>
      {label} ({value})
      <input id={id} type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>
  )
}

export default function FunCardStyleForm({ doc, style, onChange }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Select
        id="fc-finish"
        label={t('funCards.finish')}
        value={style.finish}
        options={FINISHES}
        group="finishes"
        onChange={finish => onChange({ finish })}
      />
      <Select
        id="fc-theme"
        label={t('funCards.theme')}
        value={style.theme}
        options={THEMES}
        group="themes"
        onChange={theme => onChange({ theme })}
      />
      <Select
        id="fc-labels"
        label={t('funCards.labelLangs')}
        value={style.labels}
        options={LABEL_LANGS}
        group="labelLangs"
        onChange={labels => onChange({ labels })}
      />
      <Select
        id="fc-wm"
        label={t('funCards.watermark')}
        value={style.watermark}
        options={WATERMARK_STYLES}
        group="watermarks"
        onChange={watermark => onChange({ watermark })}
      />
      {(style.watermark === 'corner' || style.watermark === 'strip') && (
        <Select
          id="fc-wmp"
          label={t('funCards.watermarkCorner')}
          value={style.watermarkCorner}
          options={WATERMARK_CORNERS}
          group="watermarkCorners"
          onChange={watermarkCorner => onChange({ watermarkCorner })}
        />
      )}
      <Select
        id="fc-wmc"
        label={t('funCards.watermarkColor')}
        value={style.watermarkColor}
        options={WATERMARK_COLORS}
        group="watermarkColors"
        onChange={watermarkColor => onChange({ watermarkColor })}
      />
      <Range
        id="fc-wmo"
        label={t('funCards.watermarkOpacity')}
        value={style.watermarkOpacity}
        min={WATERMARK_OPACITY.min}
        max={WATERMARK_OPACITY.max}
        onChange={watermarkOpacity => onChange({ watermarkOpacity })}
      />
      <Range
        id="fc-gloss"
        label={t('funCards.gloss')}
        value={style.gloss}
        min={0}
        max={100}
        onChange={gloss => onChange({ gloss })}
      />
      <Range
        id="fc-wear"
        label={t('funCards.wear')}
        value={style.wear}
        min={0}
        max={100}
        onChange={wear => onChange({ wear })}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={style.funTitle} onChange={e => onChange({ funTitle: e.target.checked })} />
        {t('funCards.funTitle')}
      </label>
      {doc === 'licence' && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={style.signature} onChange={e => onChange({ signature: e.target.checked })} />
          {t('funCards.signature')}
        </label>
      )}
      {doc === 'licence' && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={style.grayscale} onChange={e => onChange({ grayscale: e.target.checked })} />
          {t('funCards.grayscale')}
        </label>
      )}
      <p className="text-xs text-[var(--color-muted)] sm:col-span-2">{t('funCards.watermarkFixed')}</p>
    </div>
  )
}

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { catKey, isHidden } from './helpers'
import { INPUT_CLASS } from './form-classes'
import { CATEGORIES, type Category, type Fields } from './types'

type Props = {
  fields: Fields
  onToggle: (cat: Category) => void
  onDate: (cat: Category, value: string) => void
  onToggleShown: (key: string) => void
}

/** Licence categories A1 … T: tick any, each keeps its own issue date. */
export default function CategoryPicker({ fields, onToggle, onDate, onToggleShown }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={!isHidden(fields, 'categories')}
          onChange={() => onToggleShown('categories')}
          aria-label={t('funCards.showField', { field: t('funCards.categories') })}
        />
        {t('funCards.categories')}
      </legend>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {CATEGORIES.map(cat => (
          <label key={cat} className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={catKey(cat) in fields} onChange={() => onToggle(cat)} />
            {cat}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.filter(cat => catKey(cat) in fields).map(cat => (
          <label key={cat} className="flex items-center gap-1 text-xs text-[var(--color-muted)]">
            {cat}
            <input
              value={fields[catKey(cat)] ?? ''}
              onChange={e => onDate(cat, e.target.value)}
              maxLength={10}
              placeholder="DD.MM.YYYY"
              aria-label={t('funCards.categoryDate', { cat })}
              className={`${INPUT_CLASS} w-28`}
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Card from '@/components/ui/Card'

import CategoryPicker from './CategoryPicker'
import { BUTTON_CLASS } from './form-classes'
import FunCardFieldRow from './FunCardFieldRow'
import FunCardStyleForm from './FunCardStyleForm'
import { FIELD_DEFS, isHidden } from './helpers'
import PhotoPicker from './PhotoPicker'
import type { useFunCardActions } from './use-fun-card-actions'
import type { usePhotoActions } from './use-photo-actions'
import type { DocKind } from './types'

type Props = {
  doc: DocKind
  actions: ReturnType<typeof useFunCardActions>
  photo: ReturnType<typeof usePhotoActions>
}

export default function FunCardEditor({ doc, actions, photo }: Props): ReactNode {
  const { t } = useTranslation()
  const { fields, style } = actions

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('funCards.fields')}</h2>
          <button type="button" onClick={actions.randomizeAll} className={BUTTON_CLASS}>
            <span aria-hidden>🎲</span> {t('funCards.randomAll')}
          </button>
        </div>
        {FIELD_DEFS[doc].map(def => (
          <FunCardFieldRow
            key={def.key}
            def={def}
            fields={fields}
            hidden={isHidden(fields, def.key)}
            onText={actions.setField}
            onBilingual={actions.setBilingualField}
            onRandom={actions.randomizeField}
            onToggleHidden={actions.toggleHidden}
          />
        ))}
        {doc === 'licence' && (
          <CategoryPicker
            fields={fields}
            onToggle={actions.toggleCategory}
            onDate={actions.setCategoryDate}
            onToggleShown={actions.toggleHidden}
          />
        )}
      </Card>
      {doc === 'licence' && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('funCards.photo.title')}</h2>
          <PhotoPicker photo={photo} />
        </Card>
      )}
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('funCards.look')}</h2>
        <FunCardStyleForm doc={doc} style={style} onChange={actions.setStyle} />
      </Card>
    </div>
  )
}

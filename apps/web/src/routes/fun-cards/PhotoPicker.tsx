import { useRef, type ReactNode } from 'react'
import Cropper from 'react-easy-crop'
import { useTranslation } from 'react-i18next'

import Spinner from '@/components/ui/Spinner'
import { MATTE_DOWNLOAD_MB } from '@/lib/photo-matte-types'

import { AVATARS } from './avatars/avatars'
import { BUTTON_CLASS } from './form-classes'
import PhotoThumb from './PhotoThumb'
import { BACKGROUND_COLOURS, PHOTO_ASPECT, PHOTO_BACKGROUNDS } from './types'
import type { usePhotoActions } from './use-photo-actions'

type Props = {
  photo: ReturnType<typeof usePhotoActions>
}

type RangeProps = {
  id: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}

function Range({ id, label, value, min, max, step = 1, onChange }: RangeProps): ReactNode {
  return (
    <label className="flex flex-col gap-1 text-xs text-[var(--color-muted)]" htmlFor={id}>
      {label} ({step < 1 ? value.toFixed(1) : value})
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      />
    </label>
  )
}

export default function PhotoPicker({ photo }: Props): ReactNode {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={t('funCards.photo.upload')}
          onChange={e => {
            const file = e.target.files?.[0]
            if (file) void photo.upload(file)
            e.target.value = ''
          }}
        />
        <button type="button" className={BUTTON_CLASS} onClick={() => fileRef.current?.click()}>
          {t('funCards.photo.upload')}
        </button>
        {photo.hasPhoto && (
          <>
            <button
              type="button"
              className={BUTTON_CLASS}
              disabled={photo.faceStatus === 'detecting'}
              onClick={() => void photo.autoCrop()}
            >
              {t('funCards.photo.autoCrop')}
            </button>
            <button
              type="button"
              className={BUTTON_CLASS}
              disabled={photo.faceStatus === 'detecting'}
              onClick={() => void photo.autoColor()}
            >
              {t('funCards.photo.autoColor')}
            </button>
            <button type="button" className={BUTTON_CLASS} onClick={photo.resetColor}>
              {t('funCards.photo.reset')}
            </button>
            <button type="button" className={BUTTON_CLASS} onClick={photo.remove}>
              {t('funCards.photo.remove')}
            </button>
          </>
        )}
      </div>

      <p role="status" className="text-xs text-[var(--color-muted)] empty:hidden">
        {(photo.faceStatus === 'detecting' || photo.faceStatus === 'none' || photo.faceStatus === 'failed') &&
          t(`funCards.photo.faces.${photo.faceStatus}`)}
      </p>

      {photo.faces.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">{t('funCards.photo.faces.title')}</span>
          <div className="flex flex-wrap gap-2">
            {photo.faces.map((face, index) => (
              <button
                key={`${face.rect.x}:${face.rect.y}`}
                type="button"
                aria-label={t('funCards.photo.faces.face', { n: index + 1 })}
                aria-pressed={photo.activeFace === index}
                onClick={() => photo.pickFace(index)}
                className="size-12 overflow-hidden rounded-lg border border-[var(--color-border)] transition-colors hover:border-[var(--color-primary)] aria-pressed:border-2 aria-pressed:border-[var(--color-primary)]"
              >
                <img src={face.thumb} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {AVATARS.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">{t('funCards.photo.avatars')}</span>
          <div className="flex flex-wrap gap-2">
            {AVATARS.map((avatar, index) => (
              <button
                key={avatar.id}
                type="button"
                aria-label={t('funCards.photo.avatar', { n: index + 1 })}
                onClick={() => void photo.pickAvatar(avatar)}
                className="size-12 overflow-hidden rounded-lg border border-[var(--color-border)] transition-colors hover:border-[var(--color-primary)]"
              >
                <img src={avatar.src} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {photo.hasPhoto && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">{t('funCards.photo.background.title')}</span>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {PHOTO_BACKGROUNDS.map(id => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={photo.background === id}
                  onClick={() => photo.setBackground(id)}
                  className={`${BUTTON_CLASS} inline-flex items-center gap-2 aria-pressed:border-[var(--color-primary)] aria-pressed:ring-1 aria-pressed:ring-[var(--color-primary)]`}
                >
                  {photo.matteStatus === 'working' && photo.background === id ? (
                    // The status line below announces it.
                    <span aria-hidden="true" className="inline-flex">
                      <Spinner />
                    </span>
                  ) : (
                    id !== 'original' && (
                      <span
                        aria-hidden="true"
                        className="size-4 rounded-full border border-[var(--color-border)]"
                        style={{ backgroundColor: `rgb(${BACKGROUND_COLOURS[id].join(' ')})` }}
                      />
                    )
                  )}
                  {t(`funCards.photo.background.${id}`)}
                </button>
              ))}
            </div>
            {/* On narrow screens the card preview is far above, out of view. */}
            {photo.photo && (
              <div className="relative w-24 shrink-0 lg:hidden">
                <PhotoThumb
                  photo={photo.photo}
                  label={t('funCards.photo.background.preview')}
                  className="block aspect-[3/4] w-full rounded-lg border border-[var(--color-border)]"
                />
                {photo.matteStatus === 'working' && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 grid place-items-center rounded-lg bg-black/50 text-white"
                  >
                    <Spinner />
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {t('funCards.photo.background.note', { mb: MATTE_DOWNLOAD_MB })}
          </p>
          <p role="status" className="text-xs text-[var(--color-muted)] empty:hidden">
            {(photo.matteStatus === 'working' || photo.matteStatus === 'none' || photo.matteStatus === 'failed') &&
              t(`funCards.photo.background.${photo.matteStatus}`)}
          </p>
          {photo.matteStatus === 'failed' && (
            <button type="button" className={`${BUTTON_CLASS} self-start`} onClick={photo.retryMatte}>
              {t('funCards.photo.background.retry')}
            </button>
          )}
        </div>
      )}

      {photo.error && (
        <p role="alert" className="text-sm text-red-500">
          {t(`funCards.photo.error.${photo.error}`)}
        </p>
      )}

      {photo.url && (
        <>
          <div className="relative mx-auto h-72 w-full max-w-sm overflow-hidden rounded-lg bg-black/80">
            <Cropper
              key={photo.cropKey}
              image={photo.url}
              crop={photo.crop}
              zoom={photo.zoom}
              minZoom={1}
              maxZoom={photo.maxZoom}
              onInteractionStart={photo.markMoved}
              aspect={PHOTO_ASPECT}
              initialCroppedAreaPixels={photo.initialArea ?? undefined}
              onCropChange={photo.setCrop}
              onZoomChange={photo.setZoom}
              onCropComplete={(_, pixels) => photo.setArea(pixels)}
            />
          </div>
          <Range
            id="fun-card-photo-zoom"
            label={t('funCards.photo.zoom')}
            value={photo.zoom}
            min={1}
            max={photo.maxZoom}
            step={0.1}
            onChange={zoom => {
              photo.markMoved()
              photo.setZoom(zoom)
            }}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={photo.adjust.autoLevels}
              onChange={e => photo.setAdjust({ autoLevels: e.target.checked })}
            />
            {t('funCards.photo.autoLevels')}
          </label>
          <Range
            id="fun-card-photo-brightness"
            label={t('funCards.photo.brightness')}
            value={photo.adjust.brightness}
            min={-100}
            max={100}
            onChange={brightness => photo.setAdjust({ brightness })}
          />
          <Range
            id="fun-card-photo-contrast"
            label={t('funCards.photo.contrast')}
            value={photo.adjust.contrast}
            min={-100}
            max={100}
            onChange={contrast => photo.setAdjust({ contrast })}
          />
          <Range
            id="fun-card-photo-warmth"
            label={t('funCards.photo.warmth')}
            value={photo.adjust.warmth}
            min={-100}
            max={100}
            onChange={warmth => photo.setAdjust({ warmth })}
          />
          <Range
            id="fun-card-photo-saturation"
            label={t('funCards.photo.saturation')}
            value={photo.adjust.saturation}
            min={-100}
            max={100}
            onChange={saturation => photo.setAdjust({ saturation })}
          />
        </>
      )}

      <p className="text-xs text-[var(--color-muted)]">{t('funCards.photo.rights')}</p>
      <p className="text-xs text-[var(--color-muted)]">{t('funCards.photo.local')}</p>
    </div>
  )
}

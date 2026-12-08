import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'
import type { HeroFxMode } from '@/store/ui-store'

import { DEPTH_DOWNLOAD_MB } from './depth-types'

type Props = {
  current: HeroFxMode
  /** The depth model is already on this device: no download to agree to. */
  cached: boolean
  onPick: (mode: HeroFxMode) => void
  onClose: () => void
}

const choiceClass =
  'mt-2 self-start rounded-full bg-[var(--color-primary)] px-4 py-1.5 text-[var(--color-primary-fg)] hover:opacity-90'

/** Asks what the hero photo may do: light effects (nothing to download) or the full 3D relief (the on-device depth model, said up front). */
export default function HeroEffectsDialog({ current, cached, onPick, onClose }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <Modal
      label={t('heroFx.title')}
      onClose={onClose}
      className="items-end justify-center p-0 backdrop:bg-black/70 sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-xl space-y-3 overflow-y-auto rounded-t-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-sm shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-medium">{t('heroFx.title')}</h2>
          <button
            type="button"
            data-modal-close
            aria-label={t('heroFx.close')}
            className="rounded-full px-2 text-lg leading-none hover:bg-[var(--color-border)]/40"
          >
            ✕
          </button>
        </div>
        <p className="text-[var(--color-muted)]">{t('heroFx.intro')}</p>

        <ul className="grid gap-2 sm:grid-cols-2">
          <li className="flex flex-col rounded-xl border border-[var(--color-border)] p-3">
            <p className="font-medium">{t('heroFx.lightTitle')}</p>
            <p className="text-xs text-[var(--color-muted)]">{t('heroFx.lightHint')}</p>
            <p className="mt-1 text-xs">{t('heroFx.lightSize')}</p>
            <button
              type="button"
              data-autofocus={cached ? undefined : true}
              data-modal-close
              onClick={() => onPick('light')}
              className={choiceClass}
            >
              {t(current === 'light' ? 'heroFx.active' : 'heroFx.pickLight')}
            </button>
          </li>
          <li className="flex flex-col rounded-xl border border-[var(--color-border)] p-3">
            <p className="font-medium">{t('heroFx.depthTitle')}</p>
            <p className="text-xs text-[var(--color-muted)]">{t('heroFx.depthHint')}</p>
            <p className="mt-1 text-xs">
              {cached ? t('heroFx.depthCached') : t('heroFx.depthDownload', { mb: DEPTH_DOWNLOAD_MB })}
            </p>
            <button
              type="button"
              data-autofocus={cached ? true : undefined}
              data-modal-close
              onClick={() => onPick('depth')}
              className={choiceClass}
            >
              {t(current === 'depth' ? 'heroFx.active' : cached ? 'heroFx.pickDepth' : 'heroFx.pickDepthDownload')}
            </button>
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]">
          <p>{t('heroFx.removeHint')}</p>
          {current !== 'off' && (
            <button
              type="button"
              data-modal-close
              onClick={() => onPick('off')}
              className="underline hover:no-underline"
            >
              {t('heroFx.turnOff')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

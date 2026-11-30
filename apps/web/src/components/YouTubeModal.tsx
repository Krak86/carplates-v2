import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import ThirdPartyNote from '@/components/ThirdPartyNote'
import { EMBED_REFERRER_POLICY, EMBED_SANDBOX } from '@/lib/iframe-sandbox'

type Props = {
  youtubeId: string
  description: string
  /** Heading; defaults to the crash-test one. */
  title?: string
  onClose: () => void
}

/**
 * Euro NCAP's crash-test clips are YouTube embeds, unlike NHTSA's raw .wmv files
 * (see CrashVideoModal) — no transcode/proxy needed, just point an iframe at
 * YouTube's own no-cookie player. The iframe is only created once this modal
 * mounts (i.e. only after the viewer clicks play), so rendering a result card
 * never fires a request to YouTube on its own.
 */
export default function YouTubeModal({ youtubeId, description, title, onClose }: Props): ReactNode {
  const { t } = useTranslation()

  // The result Card has a 3D `transform` for its tilt effect, which makes it the
  // containing block for `position: fixed` descendants — without a portal, this
  // modal centers on the (possibly very tall) Card instead of the viewport.
  return createPortal(
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-2xl rounded-xl bg-[var(--color-surface)] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">{title ?? t('safety.videoTitle')}</div>
            <div className="truncate text-sm text-[var(--color-muted)]">{description}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('safety.videoClose')}
            className="shrink-0 text-[var(--color-muted)] hover:text-[var(--color-fg)]"
          >
            ✕
          </button>
        </div>

        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`}
          title={description}
          className="aspect-video w-full rounded-lg"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          sandbox={EMBED_SANDBOX}
          referrerPolicy={EMBED_REFERRER_POLICY}
        />

        <p className="mt-2 text-xs text-[var(--color-muted)]">
          <ThirdPartyNote provider="YouTube" />
        </p>

        <p className="mt-2 text-xs text-[var(--color-muted)]">
          {t('safety.videoFallback')}:{' '}
          <a
            href={`https://www.youtube.com/watch?v=${youtubeId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--color-primary)] underline"
          >
            {t('safety.videoOpenOnYoutube')} ↗
          </a>
        </p>
      </div>
    </div>,
    document.body
  )
}

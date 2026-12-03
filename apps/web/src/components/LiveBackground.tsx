import { Suspense, lazy, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { useBackgroundMode } from '@/hooks/useBackgroundMode'
import { EMBED_REFERRER_POLICY, EMBED_SANDBOX } from '@/lib/iframe-sandbox'
import { STREAM_PLAYER_SIZE, isStreamMode, mapUrl, streamEmbedUrl } from '@/lib/live-background'
import { useLiveBackgroundStore } from '@/store/live-background-store'
import { useMotionStore } from '@/store/motion-store'

const AlarmBackground = lazy(() => import('@/components/AlarmBackground'))

function useCoverScale(): number {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const update = (): void =>
      setScale(Math.max(window.innerWidth / STREAM_PLAYER_SIZE.width, window.innerHeight / STREAM_PLAYER_SIZE.height))
    update()
    window.addEventListener('resize', update)
    return (): void => window.removeEventListener('resize', update)
  }, [])
  return scale
}

// Lazy-loaded (see Layout.tsx): nothing here ships until a live layer is picked.
export default function LiveBackground(): ReactNode {
  const mode = useBackgroundMode()
  const view = useLiveBackgroundStore(s => s.mapView)
  const streams = useLiveBackgroundStore(s => s.streams)
  const scale = useCoverScale()
  const paused = useMotionStore(s => s.paused)

  if (mode === 'alarm') {
    return (
      <Suspense fallback={null}>
        <AlarmBackground />
      </Suspense>
    )
  }

  const src = isStreamMode(mode) ? streamEmbedUrl(streams[mode]) : mode === 'map' ? mapUrl(view) : undefined
  if (!src) return null

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-black">
      {/* Paused: the iframe is unmounted (a stream cannot be frozen from outside), leaving the plain veil. */}
      {paused ? null : isStreamMode(mode) ? (
        <iframe
          key={src}
          src={src}
          title={`${mode} live`}
          allow="autoplay; encrypted-media"
          sandbox={EMBED_SANDBOX}
          referrerPolicy={EMBED_REFERRER_POLICY}
          tabIndex={-1}
          className="absolute top-1/2 left-1/2 max-w-none border-0"
          style={{
            width: STREAM_PLAYER_SIZE.width,
            height: STREAM_PLAYER_SIZE.height,
            transform: `translate(-50%, -50%) scale(${scale})`
          }}
        />
      ) : (
        <iframe
          key={src}
          src={src}
          title="Map"
          sandbox={EMBED_SANDBOX}
          referrerPolicy={EMBED_REFERRER_POLICY}
          tabIndex={-1}
          className="absolute inset-0 h-full w-full border-0"
        />
      )}
      {/* Same readability veil as the photo layer, so foreground text keeps its contrast. */}
      <div
        className="absolute inset-0"
        style={{ background: 'color-mix(in srgb, var(--color-bg) 55%, transparent)' }}
      />
    </div>
  )
}

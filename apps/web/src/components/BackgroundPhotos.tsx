import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useBackgroundMode } from '@/hooks/useBackgroundMode'
import { useBackgroundParallax } from '@/hooks/useBackgroundParallax'
import { OVERLAY_MIN_PERCENT } from '@/lib/background-controls'
import { getBackgroundImages } from '@/lib/background-images'
import { useBackgroundStore } from '@/store/background-store'
import { useMotionStore } from '@/store/motion-store'
import ExternalLink from '@/components/ExternalLink'

const IMAGES = getBackgroundImages()
const SWAP_DELAY_MS = 700

export default function BackgroundPhotos(): ReactNode {
  const { t } = useTranslation()
  const layerRef = useRef<HTMLDivElement>(null)
  const [displayIndex, setDisplayIndex] = useState(0)

  const heroOverride = useBackgroundStore(s => s.heroOverride)
  const activeCss = heroOverride?.css ?? IMAGES[displayIndex]?.css
  const [renderedCss, setRenderedCss] = useState(activeCss)
  // Faded out exactly while the shown image lags behind the wanted one (the swap below closes the gap).
  const visible = activeCss === renderedCss

  const photosEnabled = useBackgroundStore(s => s.photosEnabled)
  const mode = useBackgroundMode()
  const blurEnabled = useBackgroundStore(s => s.blurEnabled)
  const blurPx = useBackgroundStore(s => s.blurPx)
  const grayscaleEnabled = useBackgroundStore(s => s.grayscaleEnabled)
  const grayscalePercent = useBackgroundStore(s => s.grayscalePercent)
  const brightnessEnabled = useBackgroundStore(s => s.brightnessEnabled)
  const brightnessPercent = useBackgroundStore(s => s.brightnessPercent)
  const overlayOpacity = useBackgroundStore(s => s.overlayOpacity)
  const mouseParallaxEnabled = useBackgroundStore(s => s.mouseParallaxEnabled)
  const mouseParallaxStrength = useBackgroundStore(s => s.mouseParallaxStrength)
  const scrollParallaxEnabled = useBackgroundStore(s => s.scrollParallaxEnabled)
  const scrollParallaxStrength = useBackgroundStore(s => s.scrollParallaxStrength)
  const cycleEnabled = useBackgroundStore(s => s.cycleEnabled)
  const cycleIntervalSec = useBackgroundStore(s => s.cycleIntervalSec)
  const motionPaused = useMotionStore(s => s.paused)

  useBackgroundParallax(layerRef, {
    mouseEnabled: mouseParallaxEnabled,
    mouseStrength: mouseParallaxStrength,
    scrollEnabled: scrollParallaxEnabled,
    scrollStrength: scrollParallaxStrength
  })

  // Advances the rotation index on an interval — paused while a hero override is active,
  // so it resumes from wherever it left off once the override clears.
  useEffect(() => {
    if (!cycleEnabled || motionPaused || heroOverride || IMAGES.length < 2) return
    const intervalId = setInterval(() => {
      setDisplayIndex(i => (i + 1) % IMAGES.length)
    }, cycleIntervalSec * 1000)
    return (): void => clearInterval(intervalId)
  }, [cycleEnabled, cycleIntervalSec, heroOverride, motionPaused])

  // Fade out, swap the image while invisible, fade back in — avoids animating background-image
  // directly (browsers don't interpolate it, so it would just snap). Reacts to whatever changed
  // `activeCss` (a rotation tick, or a hero override appearing/clearing) uniformly.
  useEffect(() => {
    if (activeCss === renderedCss) return
    const swapTimeout = setTimeout(() => setRenderedCss(activeCss), SWAP_DELAY_MS)
    return (): void => clearTimeout(swapTimeout)
  }, [activeCss, renderedCss])

  if (!photosEnabled || mode !== 'images' || (!heroOverride && IMAGES.length === 0)) return null

  const filter =
    [
      blurEnabled && blurPx > 0 ? `blur(${blurPx}px)` : null,
      grayscaleEnabled && grayscalePercent > 0 ? `grayscale(${grayscalePercent}%)` : null,
      brightnessEnabled ? `brightness(${brightnessPercent}%)` : null
    ]
      .filter(Boolean)
      .join(' ') || undefined

  const creditParts = [heroOverride?.attribution?.author, heroOverride?.attribution?.license].filter(Boolean)

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          ref={layerRef}
          className="absolute inset-[-10%] bg-cover bg-center transition-opacity duration-700 ease-in-out motion-reduce:transition-none"
          style={{
            backgroundImage: renderedCss,
            filter,
            opacity: visible ? 1 : 0,
            transform:
              'translate3d(var(--bg-parallax-x, 0px), calc(var(--bg-parallax-y, 0px) + var(--bg-parallax-scroll, 0px)), 0)'
          }}
        />
        {/* Mixes toward the theme's own page background (not a fixed black) so foreground text, sized for
            --color-fg on --color-bg, keeps its intended contrast on any photo. Never below OVERLAY_MIN_PERCENT,
            even for an old saved setting of 0 or "off". */}
        <div
          className="absolute inset-0"
          style={{
            background: `color-mix(in srgb, var(--color-bg) ${Math.max(overlayOpacity, OVERLAY_MIN_PERCENT)}%, transparent)`
          }}
        />
      </div>

      {/* Outside the aria-hidden/pointer-events-none layer above — this is real, clickable
          attribution (Commons requires crediting CC-BY/CC-BY-SA images), not decoration. */}
      {creditParts.length > 0 && (
        <aside
          aria-label={t('a11y.photoCredit')}
          className="fixed right-2 bottom-1 z-0 rounded bg-black/70 px-1.5 py-0.5 text-[0.625rem] text-white/90"
        >
          {t('wiki.imageCreditBg', { credit: creditParts.join(', ') })}
          {heroOverride?.sourceUrl && (
            <>
              {' '}
              <ExternalLink href={heroOverride.sourceUrl} className="underline">
                {t('wiki.viaCommons')}
              </ExternalLink>
            </>
          )}
        </aside>
      )}
    </>
  )
}

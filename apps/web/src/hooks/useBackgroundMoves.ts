import { useBackgroundMode } from '@/hooks/useBackgroundMode'
import { getBackgroundImages } from '@/lib/background-images'
import { useBackgroundStore } from '@/store/background-store'

const IMAGE_COUNT = getBackgroundImages().length

/** True while the background can move by itself: a rotating photo set, or a live layer (map, stream, alarms). */
export function useBackgroundMoves(): boolean {
  const mode = useBackgroundMode()
  const photosEnabled = useBackgroundStore(s => s.photosEnabled)
  const cycleEnabled = useBackgroundStore(s => s.cycleEnabled)
  const heroOverride = useBackgroundStore(s => s.heroOverride)
  if (mode !== 'images') return true
  return photosEnabled && cycleEnabled && !heroOverride && IMAGE_COUNT > 1
}

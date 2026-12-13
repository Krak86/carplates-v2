import type { CarBody } from './config'

const CACHE = new Map<string, HTMLCanvasElement | null>()

/**
 * The rear-view render of a car in a paint, for the car grid and the player list: the same sprites the road uses, so it needs the
 * game chunk (fetched on demand, not at page load). `null` = this body has no render (the caller shows an emoji).
 */
export async function carThumb(body: CarBody, color: string): Promise<HTMLCanvasElement | null> {
  const key = `${body}|${color}`
  const cached = CACHE.get(key)
  if (cached !== undefined) return cached
  try {
    const assets = await import('./vehicle-assets')
    const sprite = assets.vehicleSprite(assets.BODY_MODEL[body], color, null)
    CACHE.set(key, sprite?.img ?? null)
    return sprite?.img ?? null
  } catch {
    return null
  }
}

/**
 * On-device AI models (transformers.js: OPUS-MT translation, Depth Anything for the hero 3D effect) live in Cache Storage
 * under one name. They are a device asset, not account data: "Clear device data" and the offline settings remove them,
 * a plain sign-out keeps them. Light on purpose (no transformers import), so the clear path never pulls the runtime in.
 */

/** transformers.js' default `env.cacheKey`. */
export const TRANSFORMERS_CACHE = 'transformers-cache'

/** localStorage flags that say "this model is downloaded"; they must go with the files or the UI would lie. */
export const LOCAL_MODEL_FLAG_PREFIXES = ['opus-mt-cached:', 'hero-depth-cached'] as const

/** Dispatched after the models were deleted: in-memory state that mirrors them (the hero effect mode) resets. */
export const LOCAL_MODELS_CLEARED_EVENT = 'carplates:local-models-cleared'

/** Bytes the downloaded models take (0 when none or Cache Storage is unavailable). */
export async function localModelsBytes(): Promise<number> {
  if (!('caches' in globalThis)) return 0
  try {
    if (!(await caches.has(TRANSFORMERS_CACHE))) return 0
    const cache = await caches.open(TRANSFORMERS_CACHE)
    const sizes = await Promise.all(
      (await cache.keys()).map(async request => {
        const response = await cache.match(request)
        return response ? (await response.clone().blob()).size : 0
      })
    )
    return sizes.reduce((sum, n) => sum + n, 0)
  } catch {
    return 0
  }
}

/** Deletes every downloaded model and its "downloaded" flag. Never throws (private mode / disabled storage). */
export async function clearLocalModels(): Promise<void> {
  try {
    if ('caches' in globalThis) await caches.delete(TRANSFORMERS_CACHE)
  } catch {
    /* nothing cached or storage blocked */
  }
  try {
    const stale: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && LOCAL_MODEL_FLAG_PREFIXES.some(prefix => key.startsWith(prefix))) stale.push(key)
    }
    for (const key of stale) localStorage.removeItem(key)
  } catch {
    /* private mode / disabled storage */
  }
  window.dispatchEvent(new Event(LOCAL_MODELS_CLEARED_EVENT))
}

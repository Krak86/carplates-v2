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

/**
 * Commits that `main` served while downloads were not pinned to a revision (the repos had not changed since before the
 * first download). Files and "downloaded" flags saved then are good for exactly these pins and no later ones.
 */
const UNPINNED_REVISIONS: ReadonlySet<string> = new Set([
  '82c42d95d1508037cbe7172d85fd4e940a2f3584', // opus-mt nl-en
  'e6ca587292984b343fd829b6430ed55858496525', // opus-mt en-uk
  'e050376e960175e8ddc5cff85025dc8436cddd68', // opus-mt en-ru
  '4472b7362082ad9968fee890ca0f1e5aca36b93d' // Depth Anything V2 Small
])

/** A "downloaded" flag is `<value>@<revision>` (unpinned era: `<value>`). The value when it is about `revision`, else null. */
export function flagForRevision(flag: string | null, revision: string): string | null {
  if (!flag) return null
  const [value = '', saved] = flag.split('@')
  return (saved ? saved === revision : UNPINNED_REVISIONS.has(revision)) ? value : null
}

/** Runs `task` over the cached files of `modelId` that belong to another revision than `revision`. Never throws. */
async function forOtherRevisions(
  modelId: string,
  revision: string,
  task: (cache: Cache, request: Request) => Promise<void>
): Promise<void> {
  if (!('caches' in globalThis)) return
  try {
    if (!(await caches.has(TRANSFORMERS_CACHE))) return
    const cache = await caches.open(TRANSFORMERS_CACHE)
    const repo = `/${modelId}/resolve/`
    for (const request of await cache.keys()) {
      if (request.url.includes(repo) && !request.url.includes(`${repo}${revision}/`)) await task(cache, request)
    }
  } catch {
    /* storage blocked or full: the files are downloaded again */
  }
}

/** Before a load: moves files saved without a revision under the pinned one, so nothing is downloaded twice. */
export async function adoptUnpinnedFiles(modelId: string, revision: string): Promise<void> {
  if (!UNPINNED_REVISIONS.has(revision)) return
  await forOtherRevisions(modelId, revision, async (cache, request) => {
    if (!request.url.includes('/resolve/main/')) return
    const response = await cache.match(request)
    if (!response) return
    await cache.put(request.url.replace('/resolve/main/', `/resolve/${revision}/`), response)
    await cache.delete(request)
  })
}

/** After a load of the pinned revision: frees the files of any other one. */
export async function dropOtherRevisions(modelId: string, revision: string): Promise<void> {
  await forOtherRevisions(modelId, revision, async (cache, request) => {
    await cache.delete(request)
  })
}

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

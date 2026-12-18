/**
 * A tab opened before a deploy requests a lazy chunk the deploy deleted: Vite fires `vite:preloadError` on `window`.
 * Reload once to pick up the new build. The timestamp in sessionStorage stops a reload loop when the chunk is missing
 * for another reason (offline, a broken deploy): a second error inside the window is left to the error boundary.
 */

const RELOAD_KEY = 'preload-error-reload-at'

/** A second preload error within this window means the reload did not help. */
export const PRELOAD_RELOAD_WINDOW_MS = 10_000

type Env = {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  reload: () => void
  now: () => number
}

/** True (and the reload is triggered) when this error should reload the page; false when one just happened. */
export function reloadOnceOnPreloadError(env: Env): boolean {
  try {
    const last = Number(env.storage.getItem(RELOAD_KEY))
    if (Number.isFinite(last) && last > 0 && env.now() - last < PRELOAD_RELOAD_WINDOW_MS) return false
    env.storage.setItem(RELOAD_KEY, String(env.now()))
  } catch {
    return false // storage blocked: cannot guard against a loop, so do not reload
  }
  env.reload()
  return true
}

export function installPreloadErrorReload(target: Window = window): void {
  target.addEventListener('vite:preloadError', event => {
    const reloaded = reloadOnceOnPreloadError({
      storage: target.sessionStorage,
      reload: () => target.location.reload(),
      now: Date.now
    })
    if (reloaded) event.preventDefault()
  })
}

import { describe, it, expect, vi } from 'vitest'

import { PRELOAD_RELOAD_WINDOW_MS, installPreloadErrorReload, reloadOnceOnPreloadError } from './preload-error'

const memoryStorage = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const data = new Map<string, string>()
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

describe('reloadOnceOnPreloadError', () => {
  it('reloads once, not twice within the window', () => {
    const reload = vi.fn()
    let t = 1_000
    const env = { storage: memoryStorage(), reload, now: () => t }
    expect(reloadOnceOnPreloadError(env)).toBe(true)
    t += 1_000
    expect(reloadOnceOnPreloadError(env)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads again after the window', () => {
    const reload = vi.fn()
    let t = 1_000
    const env = { storage: memoryStorage(), reload, now: () => t }
    reloadOnceOnPreloadError(env)
    t += PRELOAD_RELOAD_WINDOW_MS + 1
    expect(reloadOnceOnPreloadError(env)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload when storage is blocked (cannot guard a loop)', () => {
    const reload = vi.fn()
    const storage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {}
    }
    expect(reloadOnceOnPreloadError({ storage, reload, now: () => 1 })).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('installPreloadErrorReload', () => {
  it('prevents the default error and reloads on the first vite:preloadError only', () => {
    sessionStorage.clear()
    const reload = vi.fn()
    const target = Object.assign(new EventTarget(), {
      sessionStorage,
      location: { reload }
    }) as unknown as Window
    installPreloadErrorReload(target)
    const first = new Event('vite:preloadError', { cancelable: true })
    target.dispatchEvent(first)
    const second = new Event('vite:preloadError', { cancelable: true })
    target.dispatchEvent(second)
    expect(first.defaultPrevented).toBe(true)
    expect(second.defaultPrevented).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

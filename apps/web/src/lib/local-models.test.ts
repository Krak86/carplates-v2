import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LOCAL_MODELS_CLEARED_EVENT, TRANSFORMERS_CACHE, clearLocalModels, localModelsBytes } from '@/lib/local-models'

describe('local models', () => {
  const deleted: string[] = []

  beforeEach(() => {
    deleted.length = 0
    localStorage.clear()
    vi.stubGlobal('caches', {
      delete: (name: string) => {
        deleted.push(name)
        return Promise.resolve(true)
      },
      has: () => Promise.resolve(true),
      open: () =>
        Promise.resolve({
          keys: () =>
            Promise.resolve([new Request('https://huggingface.co/a'), new Request('https://huggingface.co/b')]),
          match: (request: Request) =>
            Promise.resolve(new Response(request.url.endsWith('/a') ? new Uint8Array(100) : new Uint8Array(50)))
        })
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('deletes the transformers cache, every "downloaded" flag and tells the app', async () => {
    localStorage.setItem('opus-mt-cached:nl-en', '1')
    localStorage.setItem('hero-depth-cached', '1')
    localStorage.setItem('carplates.theme', 'dark')
    const cleared = vi.fn()
    window.addEventListener(LOCAL_MODELS_CLEARED_EVENT, cleared)

    await clearLocalModels()

    expect(deleted).toEqual([TRANSFORMERS_CACHE])
    expect(localStorage.getItem('opus-mt-cached:nl-en')).toBeNull()
    expect(localStorage.getItem('hero-depth-cached')).toBeNull()
    expect(localStorage.getItem('carplates.theme')).toBe('dark')
    expect(cleared).toHaveBeenCalledOnce()
    window.removeEventListener(LOCAL_MODELS_CLEARED_EVENT, cleared)
  })

  it('adds up the cached files', async () => {
    expect(await localModelsBytes()).toBe(150)
  })

  it('reports 0 when nothing is cached', async () => {
    vi.stubGlobal('caches', { has: () => Promise.resolve(false) })
    expect(await localModelsBytes()).toBe(0)
  })
})

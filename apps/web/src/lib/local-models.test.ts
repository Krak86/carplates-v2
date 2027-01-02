import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  LOCAL_MODELS_CLEARED_EVENT,
  TRANSFORMERS_CACHE,
  adoptUnpinnedFiles,
  clearLocalModels,
  dropOtherRevisions,
  flagForRevision,
  localModelsBytes
} from '@/lib/local-models'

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

describe('pinned revisions', () => {
  const id = 'Xenova/opus-mt-nl-en'
  /** The revision `main` served while downloads were unpinned, and any later pin. */
  const first = '82c42d95d1508037cbe7172d85fd4e940a2f3584'
  const later = 'f'.repeat(40)
  const url = (revision: string): string => `https://huggingface.co/${id}/resolve/${revision}/config.json`
  const other = 'https://huggingface.co/Xenova/opus-mt-en-uk/resolve/main/config.json'
  let store: Map<string, Response>

  beforeEach(() => {
    store = new Map([url('main'), other].map(key => [key, new Response('{}')]))
    const urlOf = (key: Request | string): string => (typeof key === 'string' ? key : key.url)
    vi.stubGlobal('caches', {
      has: () => Promise.resolve(true),
      open: () =>
        Promise.resolve({
          keys: () => Promise.resolve([...store.keys()].map(key => new Request(key))),
          match: (key: Request) => Promise.resolve(store.get(urlOf(key))),
          put: (key: string, response: Response) => Promise.resolve(void store.set(key, response)),
          delete: (key: Request) => Promise.resolve(store.delete(urlOf(key)))
        })
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('moves files saved without a revision under the first pin, only for that model', async () => {
    await adoptUnpinnedFiles(id, first)
    expect([...store.keys()].sort()).toEqual([other, url(first)].sort())
  })

  it('never takes them for a later pin, and drops them once that one is loaded', async () => {
    await adoptUnpinnedFiles(id, later)
    expect([...store.keys()]).toContain(url('main'))
    store.set(url(later), new Response('{}'))
    await dropOtherRevisions(id, later)
    expect([...store.keys()].sort()).toEqual([other, url(later)].sort())
  })

  it('reads a "downloaded" flag only for its own revision', () => {
    expect(flagForRevision('1', first)).toBe('1')
    expect(flagForRevision('1', later)).toBeNull()
    expect(flagForRevision(`gpu@${later}`, later)).toBe('gpu')
    expect(flagForRevision(`1@${first}`, later)).toBeNull()
    expect(flagForRevision(null, first)).toBeNull()
  })
})

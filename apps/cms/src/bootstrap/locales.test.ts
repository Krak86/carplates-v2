import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOCALE, type LocaleStore, LOCALES, syncLocales } from './locales'

const fakeStore = (codes: string[], defaultCode: string | undefined): LocaleStore => ({
  codes: vi.fn(async () => codes),
  create: vi.fn(async () => {}),
  getDefault: vi.fn(async () => defaultCode),
  setDefault: vi.fn(async () => {})
})

describe('syncLocales', () => {
  it('serves uk, ru and en with uk as the default', () => {
    expect(LOCALES.map(l => l.code)).toEqual(['uk', 'ru', 'en'])
    expect(DEFAULT_LOCALE).toBe('uk')
  })

  it('creates every locale on an empty store (Strapi ships with en only, but the sync must not assume it)', async () => {
    const store = fakeStore([], undefined)
    const result = await syncLocales(store)
    expect(result).toEqual({ created: ['uk', 'ru', 'en'], defaultChanged: true })
    expect(store.create).toHaveBeenCalledTimes(3)
    expect(store.create).toHaveBeenCalledWith({ code: 'uk', name: 'Ukrainian (uk)' })
    expect(store.setDefault).toHaveBeenCalledWith('uk')
  })

  it('creates only the missing locales', async () => {
    const store = fakeStore(['en'], 'en')
    const result = await syncLocales(store)
    expect(result).toEqual({ created: ['uk', 'ru'], defaultChanged: true })
    expect(store.create).not.toHaveBeenCalledWith(expect.objectContaining({ code: 'en' }))
    expect(store.setDefault).toHaveBeenCalledWith('uk')
  })

  it('is idempotent: a second run on a synced store changes nothing', async () => {
    const store = fakeStore(['uk', 'ru', 'en'], 'uk')
    const result = await syncLocales(store)
    expect(result).toEqual({ created: [], defaultChanged: false })
    expect(store.create).not.toHaveBeenCalled()
    expect(store.setDefault).not.toHaveBeenCalled()
  })

  it('keeps locales it does not know about', async () => {
    const store = fakeStore(['uk', 'ru', 'en', 'pl'], 'uk')
    await syncLocales(store)
    expect(store.create).not.toHaveBeenCalled()
  })

  it('resets the default when an editor changed it in the admin', async () => {
    const store = fakeStore(['uk', 'ru', 'en'], 'ru')
    const result = await syncLocales(store)
    expect(result.defaultChanged).toBe(true)
    expect(store.setDefault).toHaveBeenCalledWith('uk')
  })

  it('does not swallow store errors', async () => {
    const store = fakeStore([], 'uk')
    vi.mocked(store.create).mockRejectedValueOnce(new Error('db down'))
    await expect(syncLocales(store)).rejects.toThrow('db down')
    expect(store.setDefault).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const removeClient = vi.fn(() => Promise.resolve())
const clearCachedImages = vi.fn(() => Promise.resolve())

const clearLocalModels = vi.fn(() => Promise.resolve())

vi.mock(import('@/lib/offline-storage'), () => ({ queryPersister: { removeClient }, clearCachedImages }) as never)
vi.mock(import('@/lib/local-models'), () => ({ clearLocalModels }))

const { clearDeviceData, DEVICE_DATABASES } = await import('@/lib/clear-device-data')

describe('clearDeviceData', () => {
  const deleted: string[] = []

  beforeEach(() => {
    deleted.length = 0
    removeClient.mockClear()
    clearCachedImages.mockClear()
    clearLocalModels.mockClear()
    vi.stubGlobal('indexedDB', {
      deleteDatabase: (name: string) => {
        deleted.push(name)
        const req: { onsuccess?: () => void } = {}
        queueMicrotask(() => req.onsuccess?.())
        return req
      }
    })
  })

  it('drops every local database and the cached images, never tombstones', async () => {
    await clearDeviceData()
    expect(deleted.sort()).toEqual([...DEVICE_DATABASES].sort())
    expect(removeClient).toHaveBeenCalledOnce()
    expect(clearCachedImages).toHaveBeenCalledOnce()
    expect(clearLocalModels).toHaveBeenCalledOnce()
  })

  it('resolves even when a database delete is blocked by another tab', async () => {
    vi.stubGlobal('indexedDB', {
      deleteDatabase: () => {
        const req: { onblocked?: () => void } = {}
        queueMicrotask(() => req.onblocked?.())
        return req
      }
    })
    await expect(clearDeviceData()).resolves.toBeUndefined()
  })
})

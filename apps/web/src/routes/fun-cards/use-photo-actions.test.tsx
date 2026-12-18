import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  loadSavedPhoto: vi.fn(),
  savePhoto: vi.fn(),
  deleteSavedPhoto: vi.fn()
}))

vi.mock(import('./photo-db'), () => mocks)
vi.mock(import('./avatars/avatars'), () => ({ AVATARS: [{ id: 'a.webp', src: 'a.webp' }] }))
vi.mock(
  import('./photo'),
  () =>
    ({
      MAX_UPLOAD_BYTES: 1,
      decodeImage: vi.fn(() => Promise.resolve({ naturalWidth: 3, naturalHeight: 4 })),
      imageToBlob: vi.fn(() => Promise.resolve(new Blob(['x']))),
      initialCrop: vi.fn(() => Promise.resolve({ x: 0, y: 0, width: 3, height: 4 })),
      makePhotoCanvas: vi.fn(() => ({}))
    }) as never
)

import { usePhotoActions } from './use-photo-actions'

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
})

describe('usePhotoActions placeholder', () => {
  it('shows a random avatar when nothing is saved and does not store it', async () => {
    mocks.loadSavedPhoto.mockResolvedValue(undefined)
    const { result } = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(result.current.hasPhoto).toBe(true))
    expect(result.current.isDefault).toBe(true)
    await new Promise(resolve => setTimeout(resolve, 700))
    expect(mocks.savePhoto).not.toHaveBeenCalled()
  })

  it('keeps the saved photo and does not use an avatar', async () => {
    mocks.loadSavedPhoto.mockResolvedValue({
      blob: new Blob(['y']),
      area: { x: 0, y: 0, width: 3, height: 4 },
      adjust: { brightness: 0, contrast: 0, auto: true }
    })
    const { result } = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(result.current.hasPhoto).toBe(true))
    expect(result.current.isDefault).toBe(false)
  })

  it('stores a picked avatar as a real choice', async () => {
    mocks.loadSavedPhoto.mockResolvedValue(undefined)
    const { result } = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(result.current.isDefault).toBe(true))
    await act(() => result.current.pickAvatar({ id: 'a.webp', src: 'a.webp' }))
    expect(result.current.isDefault).toBe(false)
    await waitFor(() => expect(mocks.savePhoto).toHaveBeenCalled())
  })
})

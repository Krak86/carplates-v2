import { act, renderHook, waitFor } from '@testing-library/react'
import { UPLOAD_LIMITS } from '@carplates/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  loadSavedPhoto: vi.fn(),
  savePhoto: vi.fn(),
  deleteSavedPhoto: vi.fn(),
  detectFaces: vi.fn()
}))

vi.mock(import('./photo-db'), () => mocks)
vi.mock(import('@/lib/face-detector'), () => ({ detectFaces: mocks.detectFaces, disposeFaceDetector: vi.fn() }))
vi.mock(import('./avatars/avatars'), () => ({ AVATARS: [{ id: 'a.webp', src: 'a.webp' }] }))
vi.mock(
  import('./photo'),
  () =>
    ({
      decodeImage: vi.fn(() => Promise.resolve({ naturalWidth: 1200, naturalHeight: 800 })),
      imageToBlob: vi.fn(() => Promise.resolve(new Blob(['x']))),
      faceThumb: vi.fn(() => 'data:x'),
      autoColorFor: vi.fn(() => null),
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

describe('usePhotoActions upload size', () => {
  const imageOfSize = (bytes: number): File => new File([new Uint8Array(bytes)], 'a.jpg', { type: 'image/jpeg' })

  it('rejects a file over the maximum with the size error and one under the minimum with the load error', async () => {
    mocks.loadSavedPhoto.mockResolvedValue(undefined)
    const { result } = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(result.current.hasPhoto).toBe(true)) // the placeholder avatar resets the error when it opens
    await act(() => result.current.upload(imageOfSize(UPLOAD_LIMITS.funCardPhoto.maxBytes + 1)))
    expect(result.current.error).toBe('size')
    await act(() => result.current.upload(imageOfSize(UPLOAD_LIMITS.funCardPhoto.minBytes - 1)))
    expect(result.current.error).toBe('load')
  })
})

describe('usePhotoActions faces', () => {
  const big = { x: 800, y: 100, width: 200, height: 220, score: 0.9 }
  const small = { x: 100, y: 100, width: 100, height: 110, score: 0.8 }
  const file = new File([new Uint8Array(UPLOAD_LIMITS.funCardPhoto.minBytes)], 'a.jpg', { type: 'image/jpeg' })
  const centre = { x: 300, y: 0, width: 600, height: 800 }

  async function openHook() {
    mocks.loadSavedPhoto.mockResolvedValue(undefined)
    const hook = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(hook.result.current.hasPhoto).toBe(true))
    return hook.result
  }

  it('does not search a bundled avatar, lists and crops to the largest face of an upload', async () => {
    mocks.detectFaces.mockResolvedValue([big, small])
    const result = await openHook()
    expect(mocks.detectFaces).not.toHaveBeenCalled()
    await act(() => result.current.upload(file))
    await waitFor(() => expect(result.current.faces).toHaveLength(2))
    expect(result.current.activeFace).toBe(0)
    expect(result.current.initialArea).toEqual({ x: 750, y: 10, width: 300, height: 400 })
    act(() => result.current.pickFace(1))
    expect(result.current.activeFace).toBe(1)
    expect(result.current.initialArea).toEqual({ x: 75, y: 55, width: 150, height: 200 })
    expect(result.current.maxZoom).toBe(5)
  })

  it('keeps the crop the user moved while the search ran', async () => {
    let finish: (faces: (typeof big)[]) => void = () => {}
    mocks.detectFaces.mockReturnValue(new Promise(resolve => (finish = resolve)))
    const result = await openHook()
    await act(() => result.current.upload(file))
    act(() => result.current.markMoved())
    await act(async () => finish([big]))
    expect(result.current.faces).toHaveLength(1)
    expect(result.current.initialArea).toEqual(centre)
  })

  it('drops the result for a removed photo', async () => {
    let finish: (faces: (typeof big)[]) => void = () => {}
    mocks.detectFaces.mockReturnValue(new Promise(resolve => (finish = resolve)))
    const result = await openHook()
    await act(() => result.current.upload(file))
    act(() => result.current.remove())
    await act(async () => finish([big]))
    expect(result.current.faces).toEqual([])
    expect(result.current.faceStatus).toBe('idle')
  })

  it('reports no faces and a failed detector, keeping the centre crop', async () => {
    mocks.detectFaces.mockResolvedValue([])
    const result = await openHook()
    await act(() => result.current.autoCrop())
    expect(result.current.faceStatus).toBe('none')
    expect(result.current.initialArea).toEqual(centre)
    mocks.detectFaces.mockRejectedValue(new Error('offline'))
    await act(() => result.current.autoCrop())
    expect(result.current.faceStatus).toBe('failed')
    expect(result.current.initialArea).toEqual(centre)
  })

  it('fills the colour fields a record saved earlier does not have', async () => {
    mocks.loadSavedPhoto.mockResolvedValue({
      blob: new Blob(['y']),
      area: centre,
      adjust: { autoLevels: false, brightness: 5, contrast: 0 }
    })
    const { result } = renderHook(() => usePhotoActions(false))
    await waitFor(() => expect(result.current.hasPhoto).toBe(true))
    expect(result.current.adjust).toEqual({ autoLevels: false, brightness: 5, contrast: 0, warmth: 0, saturation: 0 })
  })
})

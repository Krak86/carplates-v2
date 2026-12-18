import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCameraZoom } from './use-camera-zoom'

const streamWith = (zoom: { min: number; max: number; step?: number } | undefined): MediaStream => {
  const track = {
    getCapabilities: () => (zoom ? { zoom } : {}),
    applyConstraints: vi.fn(async () => undefined)
  }
  return { getVideoTracks: () => [track] } as unknown as MediaStream
}

describe('useCameraZoom', () => {
  it('has no range without a stream or without hardware zoom', () => {
    const { result, rerender } = renderHook(({ stream }) => useCameraZoom(stream), {
      initialProps: { stream: null as MediaStream | null }
    })
    expect(result.current.range).toBeNull()
    rerender({ stream: streamWith(undefined) })
    expect(result.current.range).toBeNull()
    rerender({ stream: streamWith({ min: 3, max: 3 }) })
    expect(result.current.range).toBeNull()
  })

  it('reads the range (default step 0.1) and starts at its minimum for each new stream', () => {
    const { result, rerender } = renderHook(({ stream }) => useCameraZoom(stream), {
      initialProps: { stream: streamWith({ min: 2, max: 8 }) }
    })
    expect(result.current.range).toEqual({ min: 2, max: 8, step: 0.1 })
    expect(result.current.zoom).toBe(2)

    act(() => result.current.setZoom(5))
    expect(result.current.zoom).toBe(5)

    rerender({ stream: streamWith({ min: 1, max: 4, step: 0.5 }) })
    expect(result.current.range).toEqual({ min: 1, max: 4, step: 0.5 })
    expect(result.current.zoom).toBe(1)
  })

  it('applies the zoom constraint to the video track', () => {
    const stream = streamWith({ min: 1, max: 4 })
    const { result } = renderHook(() => useCameraZoom(stream))
    act(() => result.current.setZoom(3))
    const track = stream.getVideoTracks()[0]
    expect(track?.applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 3 }] })
  })
})

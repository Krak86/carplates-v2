import { useState } from 'react'

type ZoomRange = { min: number; max: number; step: number }

// `zoom` isn't in the TS DOM lib yet; Chrome on Android exposes it on capable cameras (iOS Safari doesn't).
type ZoomCapabilities = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number } }
type ZoomConstraint = MediaTrackConstraintSet & { zoom?: number }

export type CameraZoom = {
  range: ZoomRange | null
  zoom: number
  setZoom: (value: number) => void
}

/** The track's zoom range, or null when the camera has no (usable) hardware zoom. */
function zoomRangeOf(stream: MediaStream | null): ZoomRange | null {
  const caps = stream?.getVideoTracks()[0]?.getCapabilities?.() as ZoomCapabilities | undefined
  if (!caps?.zoom || caps.zoom.max <= caps.zoom.min) return null
  return { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 }
}

export function useCameraZoom(stream: MediaStream | null): CameraZoom {
  // Derived from the stream during render (a stream's capabilities do not change); `zoom` restarts at the range minimum for a new stream.
  const range = zoomRangeOf(stream)
  const [zoom, setZoomValue] = useState(1)
  const [zoomedStream, setZoomedStream] = useState<MediaStream | null>(null)
  if (stream !== zoomedStream) {
    setZoomedStream(stream)
    if (range) setZoomValue(range.min)
  }

  const setZoom = (value: number): void => {
    setZoomValue(value)
    const constraint: ZoomConstraint = { zoom: value }
    stream
      ?.getVideoTracks()[0]
      ?.applyConstraints({ advanced: [constraint] })
      .catch(() => undefined)
  }

  return { range, zoom, setZoom }
}

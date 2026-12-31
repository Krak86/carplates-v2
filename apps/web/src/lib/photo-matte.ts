/** On-device background matting (MODNet in a worker). The image never leaves the browser; only the model is downloaded. */
import type { MatteRequest, MatteResponse } from './photo-matte-types'

type Pending = { resolve: (alpha: Uint8ClampedArray) => void; reject: (error: Error) => void }

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, Pending>()

/** Stops the worker and frees the model; the next call starts over. */
export function disposePhotoMatte(): void {
  worker?.terminate()
  worker = null
  for (const request of pending.values()) request.reject(new Error('Photo matte stopped'))
  pending.clear()
}

function start(): Worker {
  const next = new Worker(new URL('./photo-matte.worker.ts', import.meta.url), { type: 'module' })
  next.onmessage = ({ data }: MessageEvent<MatteResponse>): void => {
    const request = pending.get(data.id)
    pending.delete(data.id)
    if (data.type === 'matte') request?.resolve(data.alpha)
    else {
      request?.reject(new Error(data.message))
      // A failed model load stays failed inside the worker: drop it so a retry starts clean.
      disposePhotoMatte()
    }
  }
  next.onerror = (): void => disposePhotoMatte()
  return next
}

/** One alpha byte per pixel of `image`. Rejects when the model or runtime cannot load (offline, old browser). */
export async function mattePhoto(image: HTMLCanvasElement): Promise<Uint8ClampedArray> {
  const frame = await createImageBitmap(image)
  worker ??= start()
  const request: MatteRequest = { id: nextId++, frame }
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject })
    worker?.postMessage(request, [frame])
  })
}

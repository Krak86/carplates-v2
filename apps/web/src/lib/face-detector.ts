/** On-device face detection (YuNet in a worker). The image never leaves the browser; only the model file is downloaded. */
import type { FaceBox, FaceRequest, FaceResponse } from './face-detector-types'

type Pending = { resolve: (faces: FaceBox[]) => void; reject: (error: Error) => void }

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, Pending>()

/** Stops the worker and frees the model; the next call starts over. */
export function disposeFaceDetector(): void {
  worker?.terminate()
  worker = null
  for (const request of pending.values()) request.reject(new Error('Face detector stopped'))
  pending.clear()
}

function start(): Worker {
  const next = new Worker(new URL('./face-detector.worker.ts', import.meta.url), { type: 'module' })
  next.onmessage = ({ data }: MessageEvent<FaceResponse>): void => {
    const request = pending.get(data.id)
    pending.delete(data.id)
    if (data.type === 'faces') request?.resolve(data.faces)
    else {
      request?.reject(new Error(data.message))
      // A failed model load stays failed inside the worker: drop it so the next click can retry.
      disposeFaceDetector()
    }
  }
  next.onerror = (): void => disposeFaceDetector()
  return next
}

/** Faces in the image's own pixels, largest first. Rejects when the model or runtime cannot load (offline, old browser). */
export async function detectFaces(image: HTMLImageElement): Promise<FaceBox[]> {
  const frame = await createImageBitmap(image)
  worker ??= start()
  const request: FaceRequest = { id: nextId++, frame }
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject })
    worker?.postMessage(request, [frame])
  })
}

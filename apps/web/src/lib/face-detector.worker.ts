import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

import { decodeYunet, letterbox } from './face-detector.helpers'
import { FACE_INPUT_SIZE, FACE_MODEL_URL, type FaceRequest, type FaceResponse } from './face-detector-types'

// YuNet as OpenCV's FaceDetectorYN feeds it: BGR, 0-255, no normalisation, padding black.
const SIZE = FACE_INPUT_SIZE

type WorkerScope = {
  onmessage: ((event: MessageEvent<FaceRequest>) => void) | null
  postMessage: (message: FaceResponse) => void
}
const ctx = self as unknown as WorkerScope

ort.env.wasm.numThreads = 1 // multi-thread needs cross-origin isolation (COOP/COEP)
ort.env.wasm.wasmPaths = { wasm: wasmUrl }

const sessionPromise = ort.InferenceSession.create(FACE_MODEL_URL, { executionProviders: ['wasm'] })
// Reported by the first request; this only keeps the rejection from being unhandled.
sessionPromise.catch(() => {})

ctx.onmessage = async ({ data: { id, frame } }): Promise<void> => {
  try {
    const session = await sessionPromise
    const g = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })
    if (!g) throw new Error('OffscreenCanvas 2d context unavailable')
    const box = letterbox(frame.width, frame.height)
    g.fillRect(0, 0, SIZE, SIZE)
    g.drawImage(frame, box.dx, box.dy, frame.width * box.ratio, frame.height * box.ratio)

    const { data } = g.getImageData(0, 0, SIZE, SIZE)
    const plane = SIZE * SIZE
    const input = new Float32Array(3 * plane)
    for (let i = 0, p = 0; i < plane; i++, p += 4) {
      input[i] = data[p + 2]!
      input[plane + i] = data[p + 1]!
      input[2 * plane + i] = data[p]!
    }
    const out = await session.run({ input: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) })
    const outputs = Object.fromEntries(Object.entries(out).map(([name, t]) => [name, t.data as Float32Array]))
    ctx.postMessage({ type: 'faces', id, faces: decodeYunet(outputs, box) })
  } catch (err) {
    ctx.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) })
  } finally {
    frame.close()
  }
}

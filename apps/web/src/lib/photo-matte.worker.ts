import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

import { toAlpha, toModelInput } from './photo-matte.helpers'
import { MATTE_HEIGHT, MATTE_MODEL_URL, MATTE_WIDTH, type MatteRequest, type MatteResponse } from './photo-matte-types'

type WorkerScope = {
  onmessage: ((event: MessageEvent<MatteRequest>) => void) | null
  postMessage: (message: MatteResponse, transfer?: Transferable[]) => void
}
const ctx = self as unknown as WorkerScope

ort.env.wasm.numThreads = 1 // multi-thread needs cross-origin isolation (COOP/COEP)
ort.env.wasm.wasmPaths = { wasm: wasmUrl }

const sessionPromise = ort.InferenceSession.create(MATTE_MODEL_URL, { executionProviders: ['wasm'] })
// Reported by the first request; this only keeps the rejection from being unhandled.
sessionPromise.catch(() => {})

ctx.onmessage = async ({ data: { id, frame } }): Promise<void> => {
  try {
    const session = await sessionPromise
    const g = new OffscreenCanvas(MATTE_WIDTH, MATTE_HEIGHT).getContext('2d', { willReadFrequently: true })
    if (!g) throw new Error('OffscreenCanvas 2d context unavailable')
    g.drawImage(frame, 0, 0, MATTE_WIDTH, MATTE_HEIGHT)
    const { data } = g.getImageData(0, 0, MATTE_WIDTH, MATTE_HEIGHT)
    const input = toModelInput(data, MATTE_WIDTH, MATTE_HEIGHT)
    const out = await session.run({
      input: new ort.Tensor('float32', input, [1, 3, MATTE_HEIGHT, MATTE_WIDTH])
    })
    const alpha = toAlpha(out.output!.data as Float32Array, MATTE_WIDTH, MATTE_HEIGHT, frame.width, frame.height)
    ctx.postMessage({ type: 'matte', id, alpha }, [alpha.buffer])
  } catch (err) {
    ctx.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) })
  } finally {
    frame.close()
  }
}

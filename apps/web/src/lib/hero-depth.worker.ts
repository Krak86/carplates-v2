import { RawImage, env, pipeline } from '@huggingface/transformers'

import { DEPTH_MODEL_ID, type DepthRequest, type DepthResponse } from '@/components/hero-fx/depth-types'

import { configureOrtEnv } from './ort-env'

// Monocular depth for the hero 3D effect, off the main thread. WASM + int8 on purpose: the quantised ops are not all on
// WebGPU, and one 27 MB download that works everywhere beats a fast path that fails on half the phones.
type DepthPipeline = (image: RawImage) => Promise<{ depth: RawImage }>

type WorkerScope = {
  onmessage: ((event: MessageEvent<DepthRequest>) => void) | null
  postMessage: (message: DepthResponse, transfer?: Transferable[]) => void
}
const ctx = self as unknown as WorkerScope

let loading: Promise<DepthPipeline> | null = null

function load(): Promise<DepthPipeline> {
  loading ??= (async () => {
    configureOrtEnv(env, navigator.userAgent, false)
    const files = new Map<string, { loaded: number; total: number }>()
    const built = await pipeline('depth-estimation', DEPTH_MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file || !p.total) return
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
        const all = [...files.values()]
        const total = all.reduce((sum, f) => sum + f.total, 0)
        const loaded = all.reduce((sum, f) => sum + f.loaded, 0)
        ctx.postMessage({ type: 'progress', percent: Math.min(99, Math.round((loaded / total) * 100)) })
      }
    })
    ctx.postMessage({ type: 'ready' })
    return built as unknown as DepthPipeline
  })()
  // A failed load must be retryable (offline, blocked): forget it so the next request tries again.
  loading.catch(() => {
    loading = null
  })
  return loading
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))

ctx.onmessage = (event): void => {
  const request = event.data
  if (request.type === 'init') {
    load().catch((err: unknown) => ctx.postMessage({ type: 'error', message: message(err) }))
    return
  }
  const { id, width, height, rgba } = request
  load()
    .then(async run => {
      const image = new RawImage(new Uint8ClampedArray(rgba), width, height, 4)
      const { depth } = await run(image)
      // The output is one channel, min-max scaled to 0-255 (bright = near) at the input size.
      const out = new Uint8ClampedArray(depth.width * depth.height)
      const channels = depth.channels
      for (let i = 0; i < out.length; i += 1) out[i] = depth.data[i * channels] ?? 0
      ctx.postMessage({ type: 'depth', id, width: depth.width, height: depth.height, data: out.buffer }, [out.buffer])
    })
    .catch((err: unknown) => ctx.postMessage({ type: 'error', id, message: message(err) }))
}

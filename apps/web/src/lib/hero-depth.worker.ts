import { RawImage, env, pipeline } from '@huggingface/transformers'

import {
  DEPTH_MODEL_ID,
  type DepthBackend,
  type DepthRequest,
  type DepthResponse
} from '@/components/hero-fx/depth-types'

import { configureOrtEnv } from './ort-env'

// Monocular depth for the hero 3D effect, off the main thread. WebGPU + fp16 when the browser has it (the int8 ops are not
// all on the GPU provider, so the GPU path needs its own file), else WASM + int8: one 27 MB download that works everywhere.
// A WebGPU load that fails (no adapter, no shader-f16, session error) falls back to wasm in the same call.
type DepthPipeline = (image: RawImage) => Promise<{ depth: RawImage }>
type Progress = { status?: string; file?: string; loaded?: number; total?: number }
type GpuNavigator = { gpu?: { requestAdapter: () => Promise<{ features: { has: (f: string) => boolean } } | null> } }

type WorkerScope = {
  onmessage: ((event: MessageEvent<DepthRequest>) => void) | null
  postMessage: (message: DepthResponse, transfer?: Transferable[]) => void
}
const ctx = self as unknown as WorkerScope

let wantsWebGpu = false
let loading: Promise<DepthPipeline> | null = null

/** WebGPU is usable for fp16 only with an adapter that has `shader-f16`. */
async function gpuUsable(): Promise<boolean> {
  try {
    const adapter = await (navigator as unknown as GpuNavigator).gpu?.requestAdapter()
    return !!adapter?.features.has('shader-f16')
  } catch {
    return false
  }
}

async function build(backend: DepthBackend): Promise<DepthPipeline> {
  // The asyncify runtime build is the WebGPU one; the window-side check is not available in a worker, so pass it in.
  configureOrtEnv(env, navigator.userAgent, backend === 'webgpu')
  const files = new Map<string, { loaded: number; total: number }>()
  const built = await pipeline('depth-estimation', DEPTH_MODEL_ID, {
    dtype: backend === 'webgpu' ? 'fp16' : 'q8',
    device: backend,
    progress_callback: (p: Progress) => {
      if (p.status !== 'progress' || !p.file || !p.total) return
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
      const all = [...files.values()]
      const total = all.reduce((sum, f) => sum + f.total, 0)
      const loaded = all.reduce((sum, f) => sum + f.loaded, 0)
      ctx.postMessage({ type: 'progress', percent: Math.min(99, Math.round((loaded / total) * 100)) })
    }
  })
  ctx.postMessage({ type: 'ready', backend })
  return built as unknown as DepthPipeline
}

function load(): Promise<DepthPipeline> {
  loading ??= (async () => {
    if (wantsWebGpu && (await gpuUsable())) {
      try {
        return await build('webgpu')
      } catch {
        /* fall through to the CPU backend */
      }
    }
    return build('wasm')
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
    wantsWebGpu = request.webgpu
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

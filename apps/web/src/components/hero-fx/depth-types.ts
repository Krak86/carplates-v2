// Message contract between the main thread (`depth-engine.ts`) and `lib/hero-depth.worker.ts`.

/**
 * Depth Anything V2 Small (Apache-2.0), fetched from Hugging Face once: int8 (`onnx/model_quantized.onnx`, ~27 MB) on the
 * wasm CPU backend, fp16 (`onnx/model_fp16.onnx`, ~50 MB) on WebGPU (the int8 ops are not all on the GPU provider).
 */
export const DEPTH_MODEL_ID = 'onnx-community/depth-anything-v2-small'
/** Hugging Face commit of `DEPTH_MODEL_ID` (`pnpm ai:check` compares it with upstream). */
export const DEPTH_MODEL_REVISION = '4472b7362082ad9968fee890ca0f1e5aca36b93d'
/** Approximate one-time download shown in the consent popup: the model plus the (self-hosted, separate) ORT runtime. */
export const DEPTH_DOWNLOAD_MB = 32
export const DEPTH_DOWNLOAD_MB_GPU = 54

export type DepthBackend = 'webgpu' | 'wasm'

export const hasWebGpu = (): boolean => typeof navigator !== 'undefined' && 'gpu' in navigator

export type DepthRequest =
  { type: 'init'; webgpu: boolean } | { type: 'depth'; id: number; width: number; height: number; rgba: ArrayBuffer }

export type DepthResponse =
  | { type: 'progress'; percent: number | null }
  | { type: 'ready'; backend: DepthBackend }
  | { type: 'depth'; id: number; width: number; height: number; data: ArrayBuffer }
  | { type: 'error'; id?: number; message: string }

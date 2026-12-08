// Message contract between the main thread (`depth-engine.ts`) and `lib/hero-depth.worker.ts`.

/** Depth Anything V2 Small, int8 (`onnx/model_quantized.onnx`, ~27 MB, Apache-2.0), fetched from Hugging Face once. */
export const DEPTH_MODEL_ID = 'onnx-community/depth-anything-v2-small'
/** Approximate one-time download shown in the consent popup: the model plus the (self-hosted, separate) ORT runtime. */
export const DEPTH_DOWNLOAD_MB = 32

export type DepthRequest =
  { type: 'init' } | { type: 'depth'; id: number; width: number; height: number; rgba: ArrayBuffer }

export type DepthResponse =
  | { type: 'progress'; percent: number | null }
  | { type: 'ready' }
  | { type: 'depth'; id: number; width: number; height: number; data: ArrayBuffer }
  | { type: 'error'; id?: number; message: string }

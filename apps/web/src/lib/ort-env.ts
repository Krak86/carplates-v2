import { ortWasmPaths } from './ort-wasm-paths'

type OrtEnv = { backends: { onnx: unknown }; useWasmCache: boolean }

/**
 * Points transformers.js at the self-hosted onnxruntime-web runtime (strict CSP: no cdn.jsdelivr.net, no `blob:` script).
 * `useWasmCache` off = transformers imports the glue from its URL instead of wrapping it in a blob. Must run before the
 * first `pipeline()` call. `hasWebGpu` is passed in because a worker and the window detect it differently.
 */
export function configureOrtEnv(env: OrtEnv, userAgent: string, hasWebGpu: boolean): void {
  const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } }
  if (onnx.wasm) onnx.wasm.wasmPaths = ortWasmPaths(userAgent, hasWebGpu)
  env.useWasmCache = false
}

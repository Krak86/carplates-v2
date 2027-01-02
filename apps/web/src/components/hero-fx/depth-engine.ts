import { useSyncExternalStore } from 'react'

import { flagForRevision } from '@/lib/local-models'

import { createLru, DEPTH_INPUT_MAX_SIDE, fitWithin } from './helpers'
import {
  DEPTH_MODEL_REVISION,
  hasWebGpu,
  type DepthBackend,
  type DepthRequest,
  type DepthResponse
} from './depth-types'
import type { DepthMap } from './types'

/**
 * Set once the model finished loading: the consent popup then says "no download" and the effect starts by itself.
 * The value names the backend whose files are cached (`1` = wasm int8, `gpu` = WebGPU fp16), so a device that already
 * holds one never silently downloads the other. Saved as `<value>@<revision>` (`flagForRevision`).
 */
const CACHED_FLAG = 'hero-depth-cached'
const GPU_FLAG_VALUE = 'gpu'
const MAX_MAPS = 8

export type DepthStatus = {
  phase: 'idle' | 'loading' | 'ready' | 'error'
  /** Download progress 0-100 while `loading`; null before the first byte (or when cached, i.e. no download). */
  progress: number | null
  error: string | null
}

let status: DepthStatus = { phase: 'idle', progress: null, error: null }
const listeners = new Set<() => void>()
let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { resolve: (map: DepthMap) => void; reject: (err: Error) => void }>()
const maps = createLru<DepthMap>(MAX_MAPS)
const inflight = new Map<string, Promise<DepthMap>>()

function setStatus(next: DepthStatus): void {
  status = next
  for (const listener of listeners) listener()
}

function cachedFlag(): string | null {
  try {
    return flagForRevision(localStorage.getItem(CACHED_FLAG), DEPTH_MODEL_REVISION)
  } catch {
    return null
  }
}

export function isDepthModelCached(): boolean {
  const flag = cachedFlag()
  return flag === '1' || flag === GPU_FLAG_VALUE
}

/** WebGPU when the browser has it and the device does not already hold the wasm int8 files. */
function wantsWebGpu(): boolean {
  return hasWebGpu() && cachedFlag() !== '1'
}

function markCached(backend: DepthBackend): void {
  try {
    const value = backend === 'webgpu' ? GPU_FLAG_VALUE : '1'
    localStorage.setItem(CACHED_FLAG, `${value}@${DEPTH_MODEL_REVISION}`)
  } catch {
    /* private mode / disabled storage: the files stay in Cache Storage, only the flag is lost */
  }
}

function failAll(message: string): void {
  for (const pending of waiting.values()) pending.reject(new Error(message))
  waiting.clear()
}

function onMessage(event: MessageEvent<DepthResponse>): void {
  const msg = event.data
  if (msg.type === 'progress') {
    setStatus({ phase: 'loading', progress: msg.percent, error: null })
  } else if (msg.type === 'ready') {
    markCached(msg.backend)
    setStatus({ phase: 'ready', progress: null, error: null })
  } else if (msg.type === 'depth') {
    const pending = waiting.get(msg.id)
    waiting.delete(msg.id)
    pending?.resolve({ w: msg.width, h: msg.height, data: new Uint8ClampedArray(msg.data) })
  } else if (msg.id === undefined) {
    // The model could not be loaded (offline and not cached, blocked): every wait fails and the next try starts over.
    failAll(msg.message)
    setStatus({ phase: 'error', progress: null, error: msg.message })
  } else {
    const pending = waiting.get(msg.id)
    waiting.delete(msg.id)
    pending?.reject(new Error(msg.message))
  }
}

function spawn(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../../lib/hero-depth.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = onMessage
  // The backend is chosen once, before any load starts (a photo request can be the first message).
  const init: DepthRequest = { type: 'init', webgpu: wantsWebGpu() }
  worker.postMessage(init)
  worker.onerror = (): void => {
    failAll('worker failed')
    worker = null
    setStatus({ phase: 'error', progress: null, error: 'worker failed' })
  }
  return worker
}

/** Starts loading the model without a photo (the consent popup's "Download"). */
export function warmDepthModel(): void {
  if (status.phase === 'loading' || status.phase === 'ready') return
  setStatus({ phase: 'loading', progress: null, error: null })
  spawn()
}

/** The photo as RGBA at most `DEPTH_INPUT_MAX_SIDE` px wide (needs a CORS-clean image, else the canvas read throws). */
export function readPixels(img: HTMLImageElement): ImageData {
  const { w, h } = fitWithin(img.naturalWidth, img.naturalHeight, DEPTH_INPUT_MAX_SIDE)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2d canvas unavailable')
  ctx.drawImage(img, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

/** Depth of the photo behind `key` (its URL); the last few maps are kept, a repeat is instant. */
export function estimateDepth(key: string, getPixels: () => ImageData): Promise<DepthMap> {
  const known = maps.get(key)
  if (known) return Promise.resolve(known)
  const running = inflight.get(key)
  if (running) return running
  if (status.phase !== 'ready') setStatus({ phase: 'loading', progress: null, error: null })
  const job = new Promise<DepthMap>((resolve, reject) => {
    let pixels: ImageData
    try {
      pixels = getPixels()
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)))
      return
    }
    const id = nextId
    nextId += 1
    waiting.set(id, { resolve, reject })
    const rgba = pixels.data.buffer as ArrayBuffer
    const request: DepthRequest = { type: 'depth', id, width: pixels.width, height: pixels.height, rgba }
    spawn().postMessage(request, [rgba])
  })
    .then(map => {
      maps.set(key, map)
      return map
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return (): void => {
    listeners.delete(listener)
  }
}

export function useDepthStatus(): DepthStatus {
  return useSyncExternalStore(subscribe, () => status)
}

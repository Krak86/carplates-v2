import { useSyncExternalStore } from 'react'

import { createLru, DEPTH_INPUT_MAX_SIDE, fitWithin } from './helpers'
import type { DepthRequest, DepthResponse } from './depth-types'
import type { DepthMap } from './types'

/** Set once the model finished loading: the consent popup then says "no download" and the effect starts by itself. */
const CACHED_FLAG = 'hero-depth-cached'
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

export function isDepthModelCached(): boolean {
  try {
    return localStorage.getItem(CACHED_FLAG) === '1'
  } catch {
    return false
  }
}

function markCached(): void {
  try {
    localStorage.setItem(CACHED_FLAG, '1')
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
    markCached()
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
  const request: DepthRequest = { type: 'init' }
  spawn().postMessage(request)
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

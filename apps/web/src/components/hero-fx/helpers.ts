import { coverRect } from '@/components/wiki-recolor.helpers'

import type { Pose } from './types'

/** Tilt of the whole hero (level 0), degrees at pose 1. */
export const MAX_TILT_DEG = 5
/** The pointer counts as "on the photo" this many px outside its box (the corners should still tilt). */
export const POINTER_MARGIN_PX = 48
/** After this long without input the photo starts to sway by itself... */
export const IDLE_BEFORE_SWAY_MS = 1300
/** ...and rests again after this long (a loop that never stops would drain a phone for a decoration). */
export const SWAY_MAX_MS = 20000
/** Phone tilt (degrees from how it was held) that moves the pose all the way. */
export const GYRO_RANGE_DEG = 18
/** Per-frame easing toward the target pose (at 60 fps). */
export const POSE_EASE = 0.12

export const clampUnit = (value: number): number => Math.max(-1, Math.min(1, value))

/** The pointer in -1…1 from the centre of `rect` (x right, y down); null when it is farther than the margin outside. */
export function pointerToUnit(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  margin = POINTER_MARGIN_PX
): Pose | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const dx = clientX - rect.left
  const dy = clientY - rect.top
  if (dx < -margin || dy < -margin || dx > rect.width + margin || dy > rect.height + margin) return null
  return { x: clampUnit((dx / rect.width) * 2 - 1), y: clampUnit((dy / rect.height) * 2 - 1) }
}

export const easeToward = (current: number, target: number, factor: number): number =>
  current + (target - current) * factor

/** Frame-rate independent easing factor: `POSE_EASE` per 60 fps frame. */
export const easeFactor = (dtMs: number, perFrame = POSE_EASE): number =>
  1 - Math.pow(1 - perFrame, Math.min(dtMs, 100) / (1000 / 60))

/** Phone tilt in degrees (`beta` front-back, `gamma` left-right) to a pose, relative to the first reading, in any screen rotation. */
export function orientationToPose(
  beta: number,
  gamma: number,
  angle: number,
  base: { beta: number; gamma: number }
): Pose {
  const db = beta - base.beta
  const dg = gamma - base.gamma
  const norm = ((angle % 360) + 360) % 360
  let x = dg
  let y = db
  if (norm === 90) {
    x = db
    y = -dg
  } else if (norm === 270) {
    x = -db
    y = dg
  } else if (norm === 180) {
    x = -dg
    y = -db
  }
  return { x: clampUnit(x / GYRO_RANGE_DEG), y: clampUnit(y / GYRO_RANGE_DEG) }
}

/** The idle sway: a slow Lissajous loop that never reaches the edges (so a real pointer always feels bigger). */
export function swayPose(timeMs: number): Pose {
  const t = timeMs / 1000
  return { x: Math.sin(t * 0.9) * 0.45, y: Math.sin(t * 0.63 + 1.2) * 0.25 }
}

/** `texture coords = uv * scale + offset` that show an image of `imgW`×`imgH` the way `object-fit: cover` does in a `boxW`×`boxH` box. */
export function coverUv(
  imgW: number,
  imgH: number,
  boxW: number,
  boxH: number
): { scale: [number, number]; offset: [number, number] } {
  const { sx, sy, sw, sh } = coverRect(imgW, imgH, boxW, boxH)
  return { scale: [sw / imgW, sh / imgH], offset: [sx / imgW, sy / imgH] }
}

/** Mean of a depth map in 0…1: the plane that stays still while the rest of the photo moves around it. */
export function depthAnchor(data: ArrayLike<number>): number {
  if (data.length === 0) return 0.5
  let sum = 0
  for (let i = 0; i < data.length; i += 1) sum += data[i] ?? 0
  return sum / data.length / 255
}

/** The glare colour for a paint hex (`#rrggbb`): the paint lightened 55% toward white, 0-1 rgb; plain warm white without one. */
export function glareTint(hex: string | null | undefined): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '')
  if (!m) return [1, 0.97, 0.9]
  const [r, g, b] = [m[1], m[2], m[3]].map(part => parseInt(part ?? '0', 16) / 255)
  const lift = (c: number | undefined): number => (c ?? 1) * 0.45 + 0.55
  return [lift(r), lift(g), lift(b)]
}

/** Largest side of a photo sent to the depth model (the model resizes to ~518 anyway). */
export const DEPTH_INPUT_MAX_SIDE = 518

export function fitWithin(w: number, h: number, maxSide: number): { w: number; h: number } {
  const scale = Math.min(1, maxSide / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

/** A small least-recently-used map (depth maps are ~200 KB each, the last few photos are all a visitor flips between). */
export function createLru<V>(max: number): {
  get: (key: string) => V | undefined
  set: (key: string, value: V) => void
} {
  const map = new Map<string, V>()
  return {
    get(key) {
      const value = map.get(key)
      if (value === undefined) return undefined
      map.delete(key)
      map.set(key, value)
      return value
    },
    set(key, value) {
      map.delete(key)
      map.set(key, value)
      while (map.size > max) {
        const oldest = map.keys().next()
        if (oldest.done) break
        map.delete(oldest.value)
      }
    }
  }
}

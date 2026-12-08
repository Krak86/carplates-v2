import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

import {
  IDLE_BEFORE_SWAY_MS,
  MAX_TILT_DEG,
  SWAY_MAX_MS,
  easeFactor,
  easeToward,
  orientationToPose,
  pointerToUnit,
  swayPose
} from './helpers'
import type { Pose, PoseState } from './types'

type Options = {
  /** The photo box the pointer is measured against; its own CSS variables carry the level-0 tilt and glare. */
  container: RefObject<HTMLElement | null>
  enabled: boolean
  /** Level 0 (CSS tilt + glare). Off while the WebGL relief draws the parallax itself, so the two never add up. */
  cssTilt: boolean
  /** Phone tilt drives the pose (the caller asked for the permission from a tap). */
  gyro: boolean
  /** The 💡 toggle: the cursor light follows the pointer without Shift. */
  lightLatched: boolean
  /** Called after every pose update (the depth renderer draws from it, so it needs no loop of its own). */
  onFrame?: RefObject<(() => void) | null>
}

const WAKE_EVENT = 'hero-fx-wake'
const VARS = ['rx', 'ry', 'gx', 'gy', 'sx', 'sy', 'glare'] as const

const newState = (): PoseState => ({ x: 0, y: 0, lightX: 0.5, lightY: 0.5, light: 0 })

/**
 * Drives the hero effects: one rAF loop, running only while the photo is on screen, that eases a pose toward the pointer,
 * the phone's tilt or the idle sway and writes it as CSS variables (`--hero-rx/ry/gx/gy/sx/sy/glare`, no React render) for
 * level 0 and into the returned mutable state for the depth renderer.
 */
export function useHeroPose({
  container,
  enabled,
  cssTilt,
  gyro,
  lightLatched,
  onFrame
}: Options): RefObject<PoseState> {
  const state = useRef<PoseState>(newState())
  const latched = useRef(lightLatched)
  const cssWanted = useRef(cssTilt)

  useEffect(() => {
    latched.current = lightLatched
    cssWanted.current = cssTilt
    // The loop rests when the pose is settled: tell it a setting changed.
    container.current?.dispatchEvent(new Event(WAKE_EVENT))
  }, [container, lightLatched, cssTilt])

  useEffect(() => {
    const node = container.current
    if (!enabled || !node) return
    const pose = state.current
    let pointer: Pose | null = null
    let tilt: Pose | null = null
    let shift = false
    let lastInput = performance.now()
    let swayStart = 0
    let visible = true
    let raf = 0
    let last = 0
    let gyroBase: { beta: number; gamma: number } | null = null
    // How much of the pose the CSS tilt shows: eases to 0 when the WebGL relief takes the parallax over (no snap).
    let cssK = cssWanted.current ? 1 : 0
    // Light is held by the 💡 latch or, on desktop, by Shift.
    const wantsLight = (): boolean => shift || latched.current

    const onPointerMove = (event: PointerEvent): void => {
      pointer = pointerToUnit(event.clientX, event.clientY, node.getBoundingClientRect())
      if (pointer) {
        lastInput = performance.now()
        swayStart = 0
      }
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Shift') shift = event.type === 'keydown'
    }
    const onOrientation = (event: DeviceOrientationEvent): void => {
      if (event.beta === null || event.gamma === null) return
      gyroBase ??= { beta: event.beta, gamma: event.gamma }
      const next = orientationToPose(event.beta, event.gamma, screen.orientation?.angle ?? 0, gyroBase)
      if (!tilt || Math.abs(next.x - tilt.x) + Math.abs(next.y - tilt.y) > 0.04) {
        lastInput = performance.now()
        swayStart = 0
      }
      tilt = next
      start()
    }
    // A lifted finger or a pointer that left the window no longer points anywhere (a mouse keeps its last spot while it rests).
    const onRelease = (event: Event): void => {
      if (event instanceof PointerEvent && event.pointerType === 'mouse') return
      pointer = null
      start()
    }

    const frame = (now: number): void => {
      raf = 0
      const dt = last ? now - last : 16
      last = now
      // Pointer beats phone tilt beats the idle sway.
      let target: Pose = { x: 0, y: 0 }
      if (pointer) target = pointer
      else if (tilt) target = tilt
      const idle = now - lastInput
      let swaying = false
      if (!pointer && !tilt && idle > IDLE_BEFORE_SWAY_MS) {
        swayStart ||= now
        if (now - swayStart < SWAY_MAX_MS) {
          target = swayPose(now - swayStart)
          swaying = true
        }
      }
      const k = easeFactor(dt)
      pose.x = easeToward(pose.x, target.x, k)
      pose.y = easeToward(pose.y, target.y, k)
      const lit = !!pointer && wantsLight()
      pose.light = easeToward(pose.light, lit ? 1 : 0, easeFactor(dt, 0.18))
      if (pointer) {
        pose.lightX = (pointer.x + 1) / 2
        pose.lightY = (pointer.y + 1) / 2
      } else {
        pose.lightX = (pose.x + 1) / 2
        pose.lightY = (pose.y + 1) / 2
      }
      const cssTarget = cssWanted.current ? 1 : 0
      cssK = easeToward(cssK, cssTarget, k)
      if (cssK > 0.002 || cssTarget === 1) {
        node.style.setProperty('--hero-rx', `${(-pose.y * MAX_TILT_DEG * cssK).toFixed(2)}deg`)
        node.style.setProperty('--hero-ry', `${(pose.x * MAX_TILT_DEG * cssK).toFixed(2)}deg`)
        node.style.setProperty('--hero-gx', `${(pose.lightX * 100).toFixed(1)}%`)
        node.style.setProperty('--hero-gy', `${(pose.lightY * 100).toFixed(1)}%`)
        node.style.setProperty('--hero-sx', `${(-pose.x * 10 * cssK).toFixed(1)}px`)
        node.style.setProperty('--hero-sy', `${(8 - pose.y * 6 * cssK).toFixed(1)}px`)
        // The glare is strongest under a real pointer / tilt, a hint of it while swaying, and the light mode lifts it.
        const strength = pointer || tilt ? 1 : swaying ? 0.5 : 0
        node.style.setProperty('--hero-glare', String(Math.max(strength, pose.light) * cssK))
      } else {
        for (const name of VARS) node.style.removeProperty(`--hero-${name}`)
      }
      onFrame?.current?.()
      const settled =
        !pointer &&
        !tilt &&
        !swaying &&
        Math.abs(pose.x) < 0.002 &&
        Math.abs(pose.y) < 0.002 &&
        pose.light < 0.01 &&
        Math.abs(cssK - cssTarget) < 0.002
      if (!settled && visible && !document.hidden) raf = requestAnimationFrame(frame)
      else last = 0
    }
    const start = (): void => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame)
    }
    const wake = (event?: Event): void => {
      if (event instanceof PointerEvent) onPointerMove(event)
      start()
    }

    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting)
      if (visible) start()
    })
    observer.observe(node)
    node.addEventListener(WAKE_EVENT, start)
    window.addEventListener('pointermove', wake, { passive: true })
    window.addEventListener('pointerup', onRelease)
    window.addEventListener('pointercancel', onRelease)
    document.documentElement.addEventListener('pointerleave', onRelease)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    document.addEventListener('visibilitychange', start)
    if (gyro) window.addEventListener('deviceorientation', onOrientation)
    start()
    return (): void => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
      node.removeEventListener(WAKE_EVENT, start)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerup', onRelease)
      window.removeEventListener('pointercancel', onRelease)
      document.documentElement.removeEventListener('pointerleave', onRelease)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', start)
      window.removeEventListener('deviceorientation', onOrientation)
      Object.assign(pose, newState())
      for (const name of VARS) node.style.removeProperty(`--hero-${name}`)
    }
  }, [container, enabled, gyro, onFrame])

  return state
}

import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

import {
  IDLE_BEFORE_SWAY_MS,
  SWAY_MAX_MS,
  easeFactor,
  easeToward,
  orientationToPose,
  pointerToUnit,
  swayPose
} from './helpers'
import type { Pose, PoseState } from './types'

type Options = {
  /** The photo box the pointer is measured against. */
  container: RefObject<HTMLElement | null>
  enabled: boolean
  /** Phone tilt drives the pose (the caller asked for the permission from a tap). */
  gyro: boolean
  /** The 💡 toggle: the cursor light follows the pointer without Shift. */
  lightLatched: boolean
  /** Called after every pose update (the depth renderer draws from it, so it needs no loop of its own). */
  onFrame?: RefObject<(() => void) | null>
}

const WAKE_EVENT = 'hero-fx-wake'

const newState = (): PoseState => ({ x: 0, y: 0, lightX: 0.5, lightY: 0.5, light: 0 })

/**
 * Drives the hero effects: one rAF loop, running only while the photo is on screen, that eases a pose toward the pointer,
 * the phone's tilt or the idle sway and writes it into
 * the returned mutable state for the depth renderer.
 */
export function useHeroPose({ container, enabled, gyro, lightLatched, onFrame }: Options): RefObject<PoseState> {
  const state = useRef<PoseState>(newState())
  const latched = useRef(lightLatched)

  useEffect(() => {
    latched.current = lightLatched
    // The loop rests when the pose is settled: tell it a setting changed.
    container.current?.dispatchEvent(new Event(WAKE_EVENT))
  }, [container, lightLatched])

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
      if (event.key !== 'Shift') return
      shift = event.type === 'keydown'
      start()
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
      const lightTarget = lit ? 1 : 0
      pose.light = easeToward(pose.light, lightTarget, easeFactor(dt, 0.18))
      if (pointer) {
        pose.lightX = (pointer.x + 1) / 2
        pose.lightY = (pointer.y + 1) / 2
      } else {
        pose.lightX = (pose.x + 1) / 2
        pose.lightY = (pose.y + 1) / 2
      }
      onFrame?.current?.()
      // Rest once the pose has caught up with its target, also while a mouse sits still over the page: a pointer move, a
      // phone tilt, Shift or the 💡 latch wake the loop again, so nothing redraws a frame that would look the same.
      const settled =
        !swaying &&
        Math.abs(pose.x - target.x) < 0.002 &&
        Math.abs(pose.y - target.y) < 0.002 &&
        Math.abs(pose.light - lightTarget) < 0.01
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
    }
  }, [container, enabled, gyro, onFrame])

  return state
}

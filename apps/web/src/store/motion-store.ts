import { create } from 'zustand'

type MotionState = {
  /** Pauses the photo rotation and the live background layers (WCAG 2.2.2). Never persisted. */
  paused: boolean
  setPaused: (paused: boolean) => void
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

const startPaused = prefersReducedMotion()

/** Reduced motion starts paused, not just shortened; the header button (`MotionPauseButton`) resumes it. */
export const useMotionStore = create<MotionState>(set => ({
  paused: startPaused,
  setPaused: (paused): void => {
    set({ paused })
  }
}))

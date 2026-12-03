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

function applyPaused(paused: boolean): void {
  if (paused) document.documentElement.dataset.motionPaused = ''
  else delete document.documentElement.dataset.motionPaused
}

const startPaused = prefersReducedMotion()
applyPaused(startPaused)

/** Reduced motion starts paused, not just shortened; the header button (`MotionPauseButton`) resumes it. */
export const useMotionStore = create<MotionState>(set => ({
  paused: startPaused,
  setPaused: (paused): void => {
    applyPaused(paused)
    set({ paused })
  }
}))

import { PHOTO_SERVER_STEPS } from '@carplates/shared'

/** Steps of a photo recognition: client shrink -> upload % -> server (waiting) -> the streamed server steps -> done / error / abort. */
export const PHOTO_STEPS = ['shrink', 'upload', 'server', ...PHOTO_SERVER_STEPS] as const
export type PhotoStep = (typeof PHOTO_STEPS)[number]

export type PhotoProgress = {
  /** Bumps on every start, so a finished list from the previous photo never lingers on the new one. */
  run: number
  stage: PhotoStep | 'done' | 'error' | 'abort'
  /** Upload progress 0-100, meaningful while stage is `upload`. */
  pct: number
  /** Steps reached so far: the optional ones are listed only once reached. */
  seen: PhotoStep[]
}

export type PhotoProgressEvent =
  | { type: 'start' }
  | { type: 'step'; step: PhotoStep }
  | { type: 'upload'; pct: number }
  | { type: 'done' }
  | { type: 'error' }
  | { type: 'abort' }

export const initialPhotoProgress: PhotoProgress = { run: 0, stage: 'shrink', pct: 0, seen: [] }

/** Not every photo goes through these (a certificate read, a plate photo with no plate, a model guess): listed once reached. */
const OPTIONAL_STEPS: ReadonlySet<PhotoStep> = new Set(['document', 'registry', 'cars', 'compare'])

const isLive = (p: PhotoProgress): boolean => p.stage !== 'done' && p.stage !== 'error' && p.stage !== 'abort'

export function photoProgressReducer(state: PhotoProgress, event: PhotoProgressEvent): PhotoProgress {
  switch (event.type) {
    case 'start':
      return { run: state.run + 1, stage: 'shrink', pct: 0, seen: [] }
    case 'step':
      // Ignore late events after the run ended (an aborted request can still resolve a step).
      if (!isLive(state)) return state
      return {
        ...state,
        stage: event.step,
        seen: state.seen.includes(event.step) ? state.seen : [...state.seen, event.step]
      }
    case 'upload': {
      if (state.stage !== 'upload') return state
      const pct = Math.max(state.pct, Math.min(100, Math.round(event.pct)))
      return pct === state.pct ? state : { ...state, pct }
    }
    case 'done':
      return isLive(state) ? { ...state, stage: 'done' } : state
    case 'error':
      return isLive(state) ? { ...state, stage: 'error' } : state
    case 'abort':
      return isLive(state) ? { ...state, stage: 'abort' } : state
  }
}

export type PhotoStepView = { step: PhotoStep; status: 'done' | 'active' | 'todo' }

/** The list to draw: every listed step with its state (the optional steps only once reached). */
export function photoStepViews(p: PhotoProgress): PhotoStepView[] {
  const steps = PHOTO_STEPS.filter(s => !OPTIONAL_STEPS.has(s) || p.seen.includes(s))
  const at = p.stage === 'done' ? steps.length : steps.indexOf(p.stage as PhotoStep)
  return steps.map((step, i) => ({ step, status: i < at ? 'done' : i === at ? 'active' : 'todo' }))
}

/** Whether the list is still worth showing (the success list lingers a moment in the component; errors show their own message). */
export const isPhotoProgressLive = isLive

/** Client-side steps of a photo recognition: shrink -> upload % -> server -> (model guess) -> done / error / abort. */
export const PHOTO_STEPS = ['shrink', 'upload', 'server', 'model'] as const
export type PhotoStep = (typeof PHOTO_STEPS)[number]

export type PhotoProgress = {
  /** Bumps on every start, so a finished list from the previous photo never lingers on the new one. */
  run: number
  stage: PhotoStep | 'done' | 'error' | 'abort'
  /** Upload progress 0-100, meaningful while stage is `upload`. */
  pct: number
  /** The model-guess step was reached: only then it is listed (most photos never need it). */
  guessing: boolean
}

export type PhotoProgressEvent =
  | { type: 'start' }
  | { type: 'step'; step: PhotoStep }
  | { type: 'upload'; pct: number }
  | { type: 'done' }
  | { type: 'error' }
  | { type: 'abort' }

export const initialPhotoProgress: PhotoProgress = { run: 0, stage: 'shrink', pct: 0, guessing: false }

const isLive = (p: PhotoProgress): boolean => p.stage !== 'done' && p.stage !== 'error' && p.stage !== 'abort'

export function photoProgressReducer(state: PhotoProgress, event: PhotoProgressEvent): PhotoProgress {
  switch (event.type) {
    case 'start':
      return { run: state.run + 1, stage: 'shrink', pct: 0, guessing: false }
    case 'step':
      // Ignore late events after the run ended (an aborted request can still resolve a step).
      if (!isLive(state)) return state
      return { ...state, stage: event.step, guessing: state.guessing || event.step === 'model' }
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

/** The list to draw: every listed step with its state (the model step only once reached). */
export function photoStepViews(p: PhotoProgress): PhotoStepView[] {
  const steps = PHOTO_STEPS.filter(s => s !== 'model' || p.guessing)
  const at = p.stage === 'done' ? steps.length : steps.indexOf(p.stage as PhotoStep)
  return steps.map((step, i) => ({ step, status: i < at ? 'done' : i === at ? 'active' : 'todo' }))
}

/** Whether the list is still worth showing (the success list lingers a moment in the component; errors show their own message). */
export const isPhotoProgressLive = isLive

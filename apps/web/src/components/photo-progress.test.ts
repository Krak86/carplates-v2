import { describe, expect, it } from 'vitest'

import { initialPhotoProgress, photoProgressReducer, photoStepViews } from './photo-progress'
import type { PhotoProgress, PhotoProgressEvent } from './photo-progress'

const run = (...events: PhotoProgressEvent[]): PhotoProgress =>
  events.reduce(photoProgressReducer, initialPhotoProgress)

describe('photoProgressReducer', () => {
  it('walks shrink -> upload -> server -> done', () => {
    let p = run({ type: 'start' })
    expect(photoStepViews(p).map(v => v.status)).toEqual(['active', 'todo', 'todo'])
    p = photoProgressReducer(p, { type: 'step', step: 'upload' })
    p = photoProgressReducer(p, { type: 'upload', pct: 40.4 })
    expect(p.pct).toBe(40)
    p = photoProgressReducer(p, { type: 'step', step: 'server' })
    expect(photoStepViews(p).map(v => v.status)).toEqual(['done', 'done', 'active'])
    p = photoProgressReducer(p, { type: 'done' })
    expect(photoStepViews(p).every(v => v.status === 'done')).toBe(true)
  })

  it('lists the model step only once reached', () => {
    const p = run({ type: 'start' }, { type: 'step', step: 'server' }, { type: 'step', step: 'model' })
    expect(photoStepViews(p).map(v => v.step)).toEqual(['shrink', 'upload', 'server', 'model'])
    expect(photoStepViews(p).at(-1)?.status).toBe('active')
  })

  it('never moves the upload % backwards or outside 0-100', () => {
    const p = run(
      { type: 'start' },
      { type: 'step', step: 'upload' },
      { type: 'upload', pct: 70 },
      { type: 'upload', pct: 30 },
      { type: 'upload', pct: 250 }
    )
    expect(p.pct).toBe(100)
  })

  it('ignores upload % outside the upload step', () => {
    expect(run({ type: 'start' }, { type: 'upload', pct: 50 }).pct).toBe(0)
  })

  it('ignores late events after the run ended', () => {
    const p = run({ type: 'start' }, { type: 'abort' }, { type: 'step', step: 'server' }, { type: 'done' })
    expect(p.stage).toBe('abort')
  })

  it('start bumps the run and resets everything', () => {
    const p = run({ type: 'start' }, { type: 'step', step: 'model' }, { type: 'error' }, { type: 'start' })
    expect(p).toMatchObject({ run: 2, stage: 'shrink', pct: 0, guessing: false })
  })
})

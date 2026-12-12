import { describe, expect, it } from 'vitest'

import { keepPhotoModelGuesses, photoModelsResponseSchema } from './photoModels.js'

describe('keepPhotoModelGuesses', () => {
  it('drops everything when the top guess is weak', () => {
    expect(keepPhotoModelGuesses([{ score: 0.34 }, { score: 0.3 }])).toEqual([])
    expect(keepPhotoModelGuesses([])).toEqual([])
  })

  it('keeps the top guess and at most two alternatives that clear the alternative bar', () => {
    const out = keepPhotoModelGuesses([{ score: 0.9 }, { score: 0.2 }, { score: 0.05 }, { score: 0.04 }])
    expect(out.map(g => g.score)).toEqual([0.9, 0.2])
    expect(keepPhotoModelGuesses([{ score: 0.5 }, { score: 0.4 }, { score: 0.3 }, { score: 0.2 }])).toHaveLength(3)
  })
})

describe('photoModelsResponseSchema', () => {
  it('accepts a car with a guess, rejects one without', () => {
    const car = {
      box: { x: 0, y: 0, w: 1, h: 1 },
      guesses: [{ make: 'dodge', model: 'challenger', makeName: 'Dodge', modelName: 'Challenger', score: 0.9 }]
    }
    expect(photoModelsResponseSchema.safeParse({ cars: [car] }).success).toBe(true)
    expect(photoModelsResponseSchema.safeParse({ cars: [{ ...car, guesses: [] }] }).success).toBe(false)
  })
})

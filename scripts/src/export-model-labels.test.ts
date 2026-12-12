import { describe, expect, it } from 'vitest'

import { labelFor, plainCyrillic } from './export-model-labels.js'

describe('plainCyrillic', () => {
  it('drops accent marks', () => expect(plainCyrillic('Ла́да')).toBe('Лада'))
  it('rejects empty and latin-only-less text', () => {
    expect(plainCyrillic(null)).toBeNull()
    expect(plainCyrillic('  ')).toBeNull()
    expect(plainCyrillic('123')).toBeNull()
  })
})

describe('labelFor', () => {
  const row = { makeSlug: 'lada', modelSlug: '2109', makeName: 'Lada', modelName: '2109', n: 5 }
  it('keys by make/model and builds both prompts', () => {
    expect(labelFor(row, 'Лада')).toMatchObject({
      key: 'lada/2109',
      prompts: { en: 'a photo of a Lada 2109 car', ua: 'фото автомобіля Лада 2109' }
    })
  })
  it('falls back to the make name and does not repeat the make in the model', () => {
    expect(labelFor({ ...row, modelName: 'Lada 2109' }, null).prompts).toEqual({
      en: 'a photo of a Lada 2109 car',
      ua: 'фото автомобіля Lada 2109'
    })
  })
})

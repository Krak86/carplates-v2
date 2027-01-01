import { describe, it, expect } from 'vitest'

import { modelNickname, shownModelNickname } from './modelNicknames.js'

describe('modelNickname', () => {
  it.each([
    ['БАЗ', 'А079.14', 'Еталон'],
    ['БАЗ  А079.14', 'А079.14', 'Еталон'],
    ['БАЗ', 'А079.13Ш', 'Еталон'],
    ['БАЗ  А079.20 ЭТАЛОН', 'А079.20 ЭТАЛОН', 'Еталон'],
    ['баз', 'a079.04', 'Еталон'],
    ['БАЗ  2215', '2215', 'Дельфін'],
    ['БАЗ', '22154', 'Дельфін'],
    ['БАЗ', 'А081.10', 'Волошка'],
    ['БАЗ  А148.2', 'А148.2', 'Еталон'],
    ['БАЗ  А1481', 'А1481', 'Еталон'],
    ['БАЗ  А11110', 'А11110', 'Еталон'],
    ['ЕТАЛОН', 'А08116Ш-0000040', 'Еталон'],
    ['ЕТАЛОН  А08116Ш', 'А08116Ш', 'Еталон'],
    ['ЕТАЛОН', 'А08128-0000030', 'Еталон'],
    ['ЕТАЛОН  А-081.11Ш', 'А-081.11Ш', 'Еталон']
  ])('%s %s -> %s', (brand, model, name) => {
    expect(modelNickname(brand, model)).toBe(name)
  })

  it('reads the code from the brand when the model has none', () => {
    expect(modelNickname('БАЗ  А079.19', '')).toBe('Еталон')
    expect(modelNickname('БАЗ  2215', null)).toBe('Дельфін')
  })

  it('gives no name without evidence', () => {
    // БАЗ А081 other than the А08110 «Волошка», ЕТАЛОН А079, an unknown БАЗ truck, another maker with the same code.
    expect(modelNickname('БАЗ', 'А081.11')).toBeNull()
    expect(modelNickname('ЕТАЛОН', 'А-079.54')).toBeNull()
    expect(modelNickname('БАЗ', 'Т713.10')).toBeNull()
    expect(modelNickname('ГАЗ', '2215')).toBeNull()
    expect(modelNickname('БАЗ', '')).toBeNull()
    expect(modelNickname(null, 'А079.14')).toBeNull()
  })
})

describe('shownModelNickname', () => {
  it('hides a name that repeats the brand', () => {
    expect(shownModelNickname('БАЗ', 'А079.14')).toBe('Еталон')
    expect(shownModelNickname('ЕТАЛОН  А08116Ш', 'А08116Ш')).toBeNull()
    expect(shownModelNickname(null, null)).toBeNull()
  })
})

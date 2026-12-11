import { describe, expect, it } from 'vitest'

import { detectPersonalData, personalDataKinds, redactPersonalData } from './personalData.js'

const kindsOf = (text: string) => personalDataKinds(detectPersonalData(text))

describe('detectPersonalData', () => {
  it('finds e-mail, phone, card, IBAN and tax number', () => {
    expect(kindsOf('пишіть на ivan.petrenko@gmail.com')).toEqual(['email'])
    expect(kindsOf('мій номер 067 123 45 67')).toEqual(['phone'])
    expect(kindsOf('+38 (050) 123-45-67')).toEqual(['phone'])
    expect(kindsOf('call +44 20 7946 0958 please')).toEqual(['phone'])
    expect(kindsOf('карта 4111 1111 1111 1111')).toEqual(['card'])
    expect(kindsOf('UA21 3223 1300 0002 6007 2335 6600 1')).toEqual(['iban'])
    expect(kindsOf('ІПН 3123456789')).toEqual(['taxId'])
  })

  it('does not flag plates, VINs, years, mileage or a card number that fails Luhn', () => {
    expect(kindsOf('Чий номер AA 1234 BB?')).toEqual([])
    expect(kindsOf('VIN WVWZZZ1JZXW000001 перевірити')).toEqual([])
    expect(kindsOf('Golf 7 2015 року, пробіг 150 000 км')).toEqual([])
    expect(kindsOf('4111 1111 1111 1112')).toEqual([])
    expect(kindsOf('Які типові несправності у VW Golf 7?')).toEqual([])
  })

  it('does not report one span twice (a card is not also a phone or tax number)', () => {
    expect(detectPersonalData('4111111111111111')).toHaveLength(1)
  })
})

describe('redactPersonalData', () => {
  it('replaces every detected span with ***', () => {
    expect(redactPersonalData('пишіть a@b.com або 067 123 45 67, авто AA 1234 BB')).toBe(
      'пишіть *** або ***, авто AA 1234 BB'
    )
  })

  it('returns plain text untouched', () => {
    expect(redactPersonalData('Як перевірити VIN?')).toBe('Як перевірити VIN?')
  })
})

import { describe, expect, it } from 'vitest'

import type { SpeechLang } from './speech.js'
import { guessPlates, spokenToPlate } from './spokenPlate.js'

describe('spokenToPlate', () => {
  it.each<[SpeechLang, string, string]>([
    ['ua', 'а а дванадцять тридцять чотири бе бе', 'АА1234ВВ'],
    ['ua', 'Перевір номер ка а нуль нуль сім нуль і ікс.', 'КА0070ІХ'],
    ['ua', 'ве ен сорок п’ять шістдесят сім ес ка', 'ВН4567СК'],
    ['ua', 'а ве двадцять нуль п’ять ка ем', 'АВ2005КМ'],
    ['ua', 'Хто власник машини з номером КА0070? IX.', 'КА0070ІХ'],
    ['ua', 'Перевір номер АА 1234 ВВ.', 'АА1234ВВ'],
    ['ua', 'А А 12 34 бе бе, а також ціна', 'АА1234ВВ'],
    ['ru', 'вэ эс семь семь семь семь а эн', 'ВС7777АН'],
    ['ru', 'Проверь номер а е ноль пятьсот пять ка эм', 'АЕ0505КМ'],
    ['en', 'Check the plate AEO505km...', 'АЕ0505КМ'],
    ['en', 'ay ee oh five oh five kay em', 'АЕ0505КМ'],
    ['en', 'a a twelve thirty four b b please', 'АА1234ВВ'],
    ['en', 'B H four hundred fifty six seven C K', 'ВН4567СК']
  ])('%s: %s', (lang, said, plate) => {
    expect(spokenToPlate(said, lang)).toBe(plate)
  })

  it.each<[SpeechLang, string]>([
    // What the recogniser really wrote for dictated plates: letters or digits are lost, so no plate.
    ['ua', 'Перевір номер АА 1234Б.'],
    ['ua', 'Хто власник машини з номером КА007? IX.'],
    ['ua', 'BH45, 67.'],
    ['ru', 'Проверь номер в С4 АН.'],
    // Ordinary speech.
    ['ua', 'Скільки коштує шкода Октавія 2018 року?'],
    ['ua', 'Пробіг 145000, це багато.'],
    ['ua', 'Дам за неї на 2019 км більше, це ок'],
    ['ua', 'топ 10 на 2019 рік'],
    ['ru', 'а в 2015 а в 2016 году было дешевле'],
    ['ru', 'Пробег девяносто восемь тысяч километров, машина две тысячи пятнадцатого года.'],
    ['ru', 'Какой расход у Reno Duster 1,5 дизель?'],
    ['en', 'Is a BMW X5 with 120,000 miles a good buy?'],
    ['en', 'How many Tesla models three cars are registered in Ukraine?'],
    ['en', 'VIN WVWZZZ1KZ6W123456'],
    ['en', '']
  ])('%s: no plate in "%s"', (lang, said) => {
    expect(spokenToPlate(said, lang)).toBeNull()
  })
})

describe('guessPlates', () => {
  it.each<[string, string[]]>([
    ['Так, ААА 1234 ВВ.', ['АА1234ВВ']],
    ['АА 9898 ССС.', ['АА9898СС']],
    ['AA 1111C.', ['АА1111СС']],
    ['Так, АА 1234 ВВ.', ['АА1234ВВ']],
    ['AA 111C.', []],
    ['АВС 1234 ВВ', []],
    ['а 2015 а', []],
    ['топ 10 на 2019 рік', []]
  ])('"%s"', (said, plates) => {
    expect(guessPlates(said, 'ua')).toEqual(plates)
  })
})

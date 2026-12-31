import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2027-01: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
  {
    date: '2027-01-01',
    version: 'v2.2221',
    items: [
      item(
        'fix',
        'Числа та слова узгоджуються правильно («26 рядків», а не «26 рядка»), хоч би якою була мова браузера',
        'Числа и слова на украинском согласуются правильно при любом языке браузера',
        'Ukrainian counts now use the right word form whatever the browser language is'
      ),
      item(
        'fix',
        'Порівняння авто: на телефоні довгі назви показників більше не наїжджають на значення',
        'Сравнение авто: на телефоне длинные названия показателей больше не наезжают на значения',
        'Compare: on a phone long measure names no longer overlap the values'
      )
    ]
  }
]

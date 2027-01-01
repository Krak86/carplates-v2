import { item } from './core.js'
import type { ReleaseDay } from './core.js'

/** 2027-01: newest day first. */
export const DAYS: readonly ReleaseDay[] = [
  {
    date: '2027-01-01',
    version: 'v2.2236',
    items: [
      item(
        'fix',
        'Сайт більше не відкривається порожньою сторінкою після оновлення',
        'Сайт больше не открывается пустой страницей после обновления',
        'The site no longer opens as a blank page after an update'
      ),
      item(
        'new',
        'Ігри: у розділі «Грати деінде» з’явилася «Колія 67» - вантажівки та позашляховики в багнюці (відкривається в новій вкладці)',
        'Игры: в разделе «Играть в другом месте» появилась «Колея 67» - грузовики и внедорожники в грязи (открывается в новой вкладке)',
        'Games: "Play elsewhere" now has Koleya 67 - trucks and off-roaders in the mud (opens in a new tab)'
      ),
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

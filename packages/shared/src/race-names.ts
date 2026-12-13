import { formatRaceName, type RaceName } from './race.js'

/**
 * 200 fictional racer nicknames (adjective + animal, never a real racer) in ua / ru / en, shared by the race server and the web app.
 * A name is an id in 0…RACER_NAME_COUNT-1; the id is `adjective index * NOUNS.length + noun index`, so the list is a plain
 * product and every name is distinct. Ukrainian and Russian adjectives agree with the noun's gender.
 */
type Gender = 'm' | 'f'
type Adjective = { en: string; ua: Record<Gender, string>; ru: Record<Gender, string> }
type Noun = { en: string; ua: string; ru: string; g: Gender }

const same = (v: string): Record<Gender, string> => ({ m: v, f: v })

const ADJECTIVES: readonly Adjective[] = [
  { en: 'Turbo', ua: same('Турбо'), ru: same('Турбо') },
  { en: 'Night', ua: { m: 'Нічний', f: 'Нічна' }, ru: { m: 'Ночной', f: 'Ночная' } },
  { en: 'Sly', ua: { m: 'Хитрий', f: 'Хитра' }, ru: { m: 'Хитрый', f: 'Хитрая' } },
  { en: 'Rusty', ua: { m: 'Іржавий', f: 'Іржава' }, ru: { m: 'Ржавый', f: 'Ржавая' } },
  { en: 'Lucky', ua: { m: 'Щасливий', f: 'Щаслива' }, ru: { m: 'Счастливый', f: 'Счастливая' } },
  { en: 'Silent', ua: { m: 'Тихий', f: 'Тиха' }, ru: { m: 'Тихий', f: 'Тихая' } },
  { en: 'Wild', ua: { m: 'Дикий', f: 'Дика' }, ru: { m: 'Дикий', f: 'Дикая' } },
  { en: 'Golden', ua: { m: 'Золотий', f: 'Золота' }, ru: { m: 'Золотой', f: 'Золотая' } },
  { en: 'Frosty', ua: { m: 'Морозний', f: 'Морозна' }, ru: { m: 'Морозный', f: 'Морозная' } },
  { en: 'Crazy', ua: { m: 'Шалений', f: 'Шалена' }, ru: { m: 'Бешеный', f: 'Бешеная' } }
]

const NOUNS: readonly Noun[] = [
  { en: 'Bison', ua: 'Зубр', ru: 'Зубр', g: 'm' },
  { en: 'Fox', ua: 'Лис', ru: 'Лис', g: 'm' },
  { en: 'Wolf', ua: 'Вовк', ru: 'Волк', g: 'm' },
  { en: 'Lynx', ua: 'Рись', ru: 'Рысь', g: 'f' },
  { en: 'Heron', ua: 'Чапля', ru: 'Цапля', g: 'f' },
  { en: 'Hawk', ua: 'Яструб', ru: 'Ястреб', g: 'm' },
  { en: 'Badger', ua: 'Борсук', ru: 'Барсук', g: 'm' },
  { en: 'Stork', ua: 'Лелека', ru: 'Аист', g: 'm' },
  { en: 'Cossack', ua: 'Козак', ru: 'Казак', g: 'm' },
  { en: 'Beetle', ua: 'Жук', ru: 'Жук', g: 'm' },
  { en: 'Hornet', ua: 'Шершень', ru: 'Шершень', g: 'm' },
  { en: 'Otter', ua: 'Видра', ru: 'Выдра', g: 'f' },
  { en: 'Falcon', ua: 'Сокіл', ru: 'Сокол', g: 'm' },
  { en: 'Raven', ua: 'Ворон', ru: 'Ворон', g: 'm' },
  { en: 'Boar', ua: 'Кабан', ru: 'Кабан', g: 'm' },
  { en: 'Pike', ua: 'Щука', ru: 'Щука', g: 'f' },
  { en: 'Bear', ua: 'Ведмідь', ru: 'Медведь', g: 'm' },
  { en: 'Moose', ua: 'Лось', ru: 'Лось', g: 'm' },
  { en: 'Owl', ua: 'Сова', ru: 'Сова', g: 'f' },
  { en: 'Viper', ua: 'Гадюка', ru: 'Гадюка', g: 'f' }
]

export const RACER_NAME_COUNT = ADJECTIVES.length * NOUNS.length
export type RacerNameLang = 'ua' | 'ru' | 'en'

/** The text of name `id` in `lang` (no number suffix); '' for an unknown id. */
export function racerNameText(id: number, lang: RacerNameLang): string {
  const adjective = ADJECTIVES[Math.floor(id / NOUNS.length)]
  const noun = NOUNS[id % NOUNS.length]
  if (!adjective || !noun || id < 0 || !Number.isInteger(id)) return ''
  if (lang === 'en') return `${adjective.en} ${noun.en}`
  return `${adjective[lang][noun.g]} ${noun[lang]}`
}

/** "Turbo Lelek 2": a `RaceName` as shown to a viewer reading `lang`. */
export const racerDisplayName = (name: RaceName, lang: RacerNameLang): string =>
  formatRaceName(racerNameText(name.id, lang), name.n)

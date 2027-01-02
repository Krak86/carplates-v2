/**
 * Settlements the name match cannot place: renamed since KOATUU, or given a wrong category (or an old spelling) in the
 * source lists. Keyed by KOATUU code; `was` must equal the KOATUU name, `name` is the current one.
 *
 * Every entry was checked in the ministry codifier (mindev.gov.ua): the same KATOTTG code, or for Звягель, Володимир
 * and Кам’янка the same hromada, carries the old name in an earlier edition (`kodifikator.xlsx`) and `name` / `raion`
 * in the edition of 07.07.2026. Add an entry only when that holds; do not guess.
 */
export type HandEntry = { was: string; name: string; raion: string }

export const HAND_LIST: Record<string, HandEntry> = {
  '0710200000': { was: 'Володимир-Волинський', name: 'Володимир', raion: 'Володимирський' },
  '1211900000': { was: 'Новомосковськ', name: 'Самар', raion: 'Самарівський' },
  '1212600000': { was: 'Першотравенськ', name: 'Шахтарське', raion: 'Синельниківський' },
  '1221411000': { was: 'Підгородне', name: 'Підгороднє', raion: 'Дніпровський' },
  '1221455800': { was: 'Слобожанське', name: 'Слобожанське', raion: 'Дніпровський' },
  '1223255300': { was: 'Гвардійське', name: 'Зарічне', raion: 'Самарівський' },
  '1224855300': { was: 'Іларіонове', name: 'Яворницьке', raion: 'Синельниківський' },
  '1421755100': { was: 'Нікольське', name: 'Микільське', raion: 'Маріупольський' },
  '1811000000': { was: 'Новоград-Волинський', name: 'Звягель', raion: 'Звягельський' },
  '2322755100': { was: 'Більмак', name: "Кам'янка", raion: 'Пологівський' },
  '3210700000': { was: 'Васильків', name: 'Васильків', raion: 'Обухівський' },
  '3222480401': { was: 'Білогородка', name: 'Білогородка', raion: 'Бучанський' },
  '3523455100': { was: 'Новгородка', name: "Кам'янець", raion: 'Кропивницький' },
  '4412100000': { was: 'Первомайськ', name: 'Сокологірськ', raion: 'Алчевський' },
  '4412900000': { was: 'Сєвєродонецьк', name: 'Сіверськодонецьк', raion: 'Сіверськодонецький' },
  '4423355100': { was: 'Новопсков', name: 'Айдар', raion: 'Старобільський' },
  '4610165500': { was: 'Рудне', name: 'Рудно', raion: 'Львівський' },
  '4611800000': { was: 'Червоноград', name: 'Шептицький', raion: 'Шептицький' },
  '4623010100': { was: 'Миколаїв', name: 'Миколаїв', raion: 'Стрийський' },
  '4810800000': { was: 'Южноукраїнськ', name: 'Південноукраїнськ', raion: 'Вознесенський' },
  '5111700000': { was: 'Южне', name: 'Південне', raion: 'Одеський' },
  '5124581101': { was: 'Зоря', name: 'Камчик', raion: 'Білгород-Дністровський' },
  '5124755100': { was: 'Тарутине', name: 'Бессарабське', raion: 'Болградський' },
  '5324255100': { was: 'Решетилівка', name: 'Решетилівка', raion: 'Полтавський' },
  '6311500000': { was: 'Первомайський', name: 'Златопіль', raion: 'Лозівський' },
  '6321755600': { was: 'Слобожанське', name: 'Слобожанське', raion: 'Чугуївський' },
  '6323310100': { was: 'Красноград', name: 'Берестин', raion: 'Берестинський' },
  '7110200000': { was: 'Ватутіне', name: 'Багачеве', raion: 'Звенигородський' },
  '7122255100': { was: 'Катеринопіль', name: 'Калинопіль', raion: 'Звенигородський' },
  '7124989001': { was: 'Червона Слобода', name: 'Слобода', raion: 'Черкаський' }
}

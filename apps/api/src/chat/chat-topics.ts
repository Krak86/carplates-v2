import type { ChatRequest, ChatSource } from '@carplates/shared'

// Topics the site has a page for but the chat has no text or tool for: the question gets a link to the page.

type Topic = { url: string; match: RegExp; titles: Record<ChatRequest['lang'], string> }

/** A word start that also works for Cyrillic, where `\b` does not. */
const words = (...stems: string[]): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${stems.join('|')})`, 'iu')

const TOPICS: readonly Topic[] = [
  {
    url: '/safety',
    match: words(
      'краш[\\s-]?тест',
      'crash[\\s-]?test',
      'euro\\s?ncap',
      'ncap',
      'iihs',
      'safety rating',
      'рейтинг\\S* (?:безпеки|безопасности)'
    ),
    titles: { ua: 'Безпека за краш-тестами', ru: 'Безопасность по краш-тестам', en: 'Crash safety' }
  },
  {
    url: '/fuel',
    match: words('палив', 'пальн', 'топлив', 'fuel', 'co2', 'со2', 'викид', 'выброс', 'emission'),
    titles: { ua: 'Паливо та викиди', ru: 'Топливо и выбросы', en: 'Fuel & emissions' }
  },
  {
    url: '/road-safety',
    match: words('дтп', 'аварі', 'авари', 'road crash', 'road accident', 'traffic accident'),
    titles: { ua: 'ДТП в Україні', ru: 'ДТП в Украине', en: 'Road crashes' }
  },
  {
    url: '/alarms',
    match: words('(?:повітрян|воздушн)\\S* (?:тривог|тревог)', 'тривог', 'тревог', 'air[\\s-]?raid'),
    titles: { ua: 'Повітряні тривоги', ru: 'Воздушные тревоги', en: 'Air raid alerts' }
  },
  {
    url: '/wanted',
    match: words('розшук(?![аи])', 'розыск(?![аи])', 'угнан', 'викраден', 'stolen', 'wanted', 'theft'),
    titles: { ua: 'Авто в розшуку', ru: 'Авто в розыске', en: 'Wanted vehicles' }
  },
  {
    url: '/auctions',
    match: words('аукціон', 'аукцион', 'auction', 'сетам'),
    titles: { ua: 'Аукціони', ru: 'Аукционы', en: 'Auctions' }
  },
  {
    url: '/customs',
    match: words('розмитн', 'растаможк', 'customs'),
    titles: { ua: 'Розмитнення', ru: 'Растаможка', en: 'Customs clearance' }
  }
]

/** Only when no topic above matched: "crash test statistics" must not also link the registry statistics. */
const STATISTICS: Topic = {
  url: '/stats',
  match: words('статистик', 'statistics'),
  titles: { ua: 'Статистика', ru: 'Статистика', en: 'Statistics' }
}

const MAX_TOPICS = 2

/** The pages that cover the question's subject, in the order above. */
export function topicLinks(lang: ChatRequest['lang'], question: string): ChatSource[] {
  const found = TOPICS.filter(t => t.match.test(question)).slice(0, MAX_TOPICS)
  const topics = found.length === 0 && STATISTICS.match.test(question) ? [STATISTICS] : found
  return topics.map(t => ({ title: t.titles[lang], url: t.url }))
}

export const lastQuestion = (request: ChatRequest): string =>
  request.messages[request.messages.length - 1]?.content ?? ''

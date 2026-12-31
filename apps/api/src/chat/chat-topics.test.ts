import { describe, expect, it } from 'vitest'

import { sources } from './chat-retrieval.js'
import { topicLinks } from './chat-topics.js'

const urls = (question: string): string[] => topicLinks('en', question).map(t => t.url)

describe('topicLinks', () => {
  it.each([
    ['Статистика по краштестам. Кіасід.', ['/safety']],
    ['Euro NCAP rating of Kia Ceed', ['/safety']],
    ['який расход топлива', ['/fuel']],
    ['скільки ДТП було торік', ['/road-safety']],
    ['повітряні тривоги в Києві', ['/alarms']],
    ['скільки авто в розшуку', ['/wanted']],
    ['ціни на аукціонах', ['/auctions']],
    ['скільки коштує розмитнення', ['/customs']],
    ['статистика реєстрацій', ['/stats']],
    ['як розшукати власника', []],
    ['формат номерного знака', []]
  ])('%s', (question, expected) => {
    expect(urls(question)).toEqual(expected)
  })

  it('titles the link in the chat language', () => {
    expect(topicLinks('ua', 'краш-тест')).toEqual([{ title: 'Безпека за краш-тестами', url: '/safety' }])
  })
})

describe('sources with a topic', () => {
  const hit = (source: 'help' | 'catalog', url: string) => ({
    docId: url,
    source,
    title: url,
    snippet: '',
    url,
    distance: 0.1
  })

  it('puts the topic page first and drops the help pages', () => {
    const links = sources([hit('help', '/about'), hit('catalog', '/cars/kia/ceed')], [], topicLinks('en', 'crash test'))
    expect(links.map(l => l.url)).toEqual(['/safety', '/cars/kia/ceed'])
  })
})

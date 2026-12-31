import type { ChatEvent, ChatRequest, ChatSource, PlateOrVin } from '@carplates/shared'

// What the visitor reads when a question needs data no available model can get. No model writes it, so it has no chip.

const TEXTS: Record<ChatRequest['lang'], { reply: string; topic: string; stats: string; auctions: string }> = {
  ua: {
    reply: 'Зараз я не можу це перевірити. Подивіться за посиланням нижче.',
    topic: 'У чаті немає цієї інформації. Вона є на сторінці за посиланням нижче.',
    stats: 'Статистика',
    auctions: 'Аукціони'
  },
  ru: {
    reply: 'Сейчас я не могу это проверить. Посмотрите по ссылке ниже.',
    topic: 'В чате нет этой информации. Она есть на странице по ссылке ниже.',
    stats: 'Статистика',
    auctions: 'Аукционы'
  },
  en: {
    reply: 'I cannot look this up right now. See the link below.',
    topic: 'The chat does not have this information. You can find it on the page linked below.',
    stats: 'Statistics',
    auctions: 'Auctions'
  }
}

/** Links to the plate or VIN of the question, else to its topic pages, else to the statistics and auction pages. */
export function fixedReply(
  lang: ChatRequest['lang'],
  found: PlateOrVin | null,
  topics: readonly ChatSource[] = []
): ChatEvent[] {
  const text = TEXTS[lang]
  const links: ChatSource[] = found
    ? [{ title: found.value, url: `/${encodeURIComponent(found.value)}` }]
    : topics.length > 0
      ? [...topics]
      : [
          { title: text.stats, url: '/stats' },
          { title: text.auctions, url: '/auctions' }
        ]
  const reply = !found && topics.length > 0 ? text.topic : text.reply
  return [{ type: 'fixed_reply' }, { type: 'token', text: reply }, { type: 'sources', sources: links }]
}

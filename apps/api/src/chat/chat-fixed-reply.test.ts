import { describe, expect, it } from 'vitest'
import { chatEventSchema, findPlateOrVin } from '@carplates/shared'
import type { ChatRequest } from '@carplates/shared'

import { fixedReply } from './chat-fixed-reply.js'

describe('fixedReply', () => {
  it.each([
    ['ua', 'Зараз я не можу це перевірити.', 'Статистика', 'Аукціони'],
    ['ru', 'Сейчас я не могу это проверить.', 'Статистика', 'Аукционы'],
    ['en', 'I cannot look this up right now.', 'Statistics', 'Auctions']
  ] satisfies [ChatRequest['lang'], string, string, string][])(
    'answers in %s with the two data pages',
    (lang, reply, stats, auctions) => {
      const [marker, token, sources] = fixedReply(lang, null)
      expect(marker).toEqual({ type: 'fixed_reply' })
      expect(token).toMatchObject({ type: 'token', text: expect.stringContaining(reply) })
      expect(sources).toEqual({
        type: 'sources',
        sources: [
          { title: stats, url: '/stats' },
          { title: auctions, url: '/auctions' }
        ]
      })
    }
  )

  it.each(['BE 7116 AA', 'WVWZZZ1JZXW000001'])('links to the page of %s', question => {
    const found = findPlateOrVin(question)
    const events = fixedReply('en', found)
    expect(events.at(-1)).toEqual({
      type: 'sources',
      sources: [{ title: found?.value, url: `/${encodeURIComponent(found?.value ?? '')}` }]
    })
    for (const event of events) expect(chatEventSchema.safeParse(event).success).toBe(true)
  })
})

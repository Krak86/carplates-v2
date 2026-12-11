import { describe, expect, it } from 'vitest'
import type { SemanticHit } from '@carplates/shared'

import { buildSystemPrompt, formatChunks, toContents } from './chat-prompt.js'

const hit: SemanticHit = {
  docId: 'h/a',
  source: 'help',
  title: 'Title',
  snippet: 'x'.repeat(2000),
  url: '/a',
  distance: 0.1
}

describe('chat prompt', () => {
  it('numbers the chunks and cuts long snippets', () => {
    const text = formatChunks([hit, { ...hit, title: 'Two' }])
    expect(text).toContain('[1] Title')
    expect(text).toContain('[2] Two')
    expect(text.length).toBeLessThan(1600)
    expect(formatChunks([])).toContain('No documents')
  })

  it('names the language and the date and fences the documents', () => {
    const prompt = buildSystemPrompt('ua', '2026-12-10', [hit])
    expect(prompt).toContain('Ukrainian')
    expect(prompt).toContain("language of the user's last message")
    expect(prompt).toContain('2026-12-10')
    expect(prompt).toMatch(/<documents>[\s\S]*\[1\] Title[\s\S]*<\/documents>/)
  })

  it('maps assistant turns to the model role', () => {
    expect(
      toContents([
        { role: 'user', content: 'hi' },
        { role: 'assistant', content: 'hello' }
      ])
    ).toEqual([
      { role: 'user', parts: [{ text: 'hi' }] },
      { role: 'model', parts: [{ text: 'hello' }] }
    ])
  })
})

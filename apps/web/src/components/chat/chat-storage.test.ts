import { beforeEach, describe, expect, it } from 'vitest'

import { chatTitle, clearConversations, deleteConversation, loadConversations, saveConversation } from './chat-storage'
import { CHAT_STORED_CONVERSATIONS } from './helpers'
import type { ChatTurn } from './types'

const turn = (text: string, role: ChatTurn['role'] = 'user'): ChatTurn => ({ role, text, tools: [], sources: [] })

describe('chat-storage', () => {
  beforeEach(() => localStorage.clear())

  it('keeps conversations newest first and updates one in place', () => {
    saveConversation('a', [turn('one')])
    saveConversation('b', [turn('two')])
    saveConversation('a', [turn('one'), turn('answer', 'assistant')])
    const list = loadConversations()
    expect(list.map(c => c.id)).toEqual(['a', 'b'])
    expect(list[0]?.turns).toHaveLength(2)
  })

  it('keeps the answer id and the rating, so a reopened chat shows the thumb', () => {
    const id = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'
    saveConversation('a', [turn('q'), { ...turn('a', 'assistant'), answerId: id, rating: 'down', reason: 'wrong' }])
    expect(loadConversations()[0]?.turns[1]).toMatchObject({ answerId: id, rating: 'down', reason: 'wrong' })
  })

  it('keeps who answered, so a reopened chat shows the same handover', () => {
    const model = { kind: 'cloud', name: 'gemini-x', fallback: 'slow' } as const
    const asked = { kind: 'local', name: 'Gemma 4 E2B' } as const
    saveConversation('a', [turn('q'), { ...turn('a', 'assistant'), model, asked }])
    expect(loadConversations()[0]?.turns[1]).toMatchObject({ model, asked })
  })

  it('keeps how long an answer took', () => {
    saveConversation('a', [turn('q'), { ...turn('a', 'assistant'), ms: 3200 }])
    expect(loadConversations()[0]?.turns[1]?.ms).toBe(3200)
  })

  it('reads a conversation saved before ratings existed', () => {
    localStorage.setItem(
      'carplates.chat.conversations',
      JSON.stringify([{ id: 'old', updatedAt: 1, turns: [{ role: 'assistant', text: 'a', sources: [] }] }])
    )
    expect(loadConversations()[0]?.turns[0]?.rating).toBeUndefined()
  })

  it('drops a conversation with an unknown rating value instead of showing it', () => {
    localStorage.setItem(
      'carplates.chat.conversations',
      JSON.stringify([{ id: 'x', updatedAt: 1, turns: [{ role: 'assistant', text: 'a', sources: [], rating: 'meh' }] }])
    )
    expect(loadConversations()).toEqual([])
  })

  it('drops text-less conversations and caps the list', () => {
    saveConversation('empty', [turn('  ')])
    expect(loadConversations()).toEqual([])
    for (let i = 0; i < CHAT_STORED_CONVERSATIONS + 3; i++) saveConversation(`c${i}`, [turn(`q${i}`)])
    const list = loadConversations()
    expect(list).toHaveLength(CHAT_STORED_CONVERSATIONS)
    expect(list[0]?.id).toBe(`c${CHAT_STORED_CONVERSATIONS + 2}`)
  })

  it('deletes one or all, and ignores corrupt data', () => {
    saveConversation('a', [turn('one')])
    saveConversation('b', [turn('two')])
    deleteConversation('a')
    expect(loadConversations().map(c => c.id)).toEqual(['b'])
    clearConversations()
    expect(localStorage.getItem('carplates.chat.conversations')).toBeNull()
    localStorage.setItem('carplates.chat.conversations', '{nope')
    expect(loadConversations()).toEqual([])
  })

  it('titles a conversation by its first question, cut short', () => {
    expect(chatTitle([turn('  hello   world ')])).toBe('hello world')
    expect(chatTitle([turn('x'.repeat(100))])).toHaveLength(60)
  })
})

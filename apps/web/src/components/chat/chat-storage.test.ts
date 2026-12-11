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

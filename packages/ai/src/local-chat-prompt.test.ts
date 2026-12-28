import { describe, expect, it } from 'vitest'

import { LOCAL_NO_ANSWER, buildLocalChatMessages, isNoAnswer } from './local-chat-prompt.js'
import type { LocalChatTurn } from './local-chat-prompt.js'

const snippet = (n: number) => ({ title: `Doc ${n}`, snippet: `text ${n}` })
const user = (content: string): LocalChatTurn => ({ role: 'user', content })
const assistant = (content: string): LocalChatTurn => ({ role: 'assistant', content })

describe('buildLocalChatMessages', () => {
  it('keeps the same start whatever the language and documents are', () => {
    const [a] = buildLocalChatMessages([user('q')], 'en', [snippet(1)])
    const [b] = buildLocalChatMessages([user('q')], 'ua', [snippet(2)])
    const cut = a!.content.indexOf('If the language')
    expect(cut).toBeGreaterThan(0)
    expect(b!.content.slice(0, cut)).toBe(a!.content.slice(0, cut))
    expect(a!.content).toContain(LOCAL_NO_ANSWER)
    expect(b!.content).toContain('use Ukrainian')
  })

  it('uses the tool rules only when the model has tools', () => {
    const [plain] = buildLocalChatMessages([user('q')], 'en', [])
    const [withTools] = buildLocalChatMessages([user('q')], 'en', [], { tools: true })
    expect(plain!.content).not.toContain('Call a tool')
    expect(withTools!.content).toContain('Call a tool')
    expect(withTools!.content).toContain(LOCAL_NO_ANSWER)
  })

  it('takes at most 3 snippets', () => {
    const [system] = buildLocalChatMessages([user('q')], 'en', [1, 2, 3, 4].map(snippet))
    expect(system!.content).toContain('[3] Doc 3')
    expect(system!.content).not.toContain('Doc 4')
  })

  it('drops the unfinished sentence of a cut snippet', () => {
    const cut = [{ title: 'T', snippet: 'Free to use. The data is published with a...' }]
    const [system] = buildLocalChatMessages([user('q')], 'en', cut)
    expect(system!.content).toContain('[1] T\nFree to use.\n</documents>')
  })

  it('keeps the last turns and starts them with a user one', () => {
    const history = [user('1'), assistant('2'), user('3'), assistant('4'), user('5')]
    const [system, ...turns] = buildLocalChatMessages(history, 'en', [])
    expect(system!.role).toBe('system')
    expect(turns).toEqual([user('3'), assistant('4'), user('5')])
  })
})

describe('isNoAnswer', () => {
  it('finds the marker, also with text around it', () => {
    expect(isNoAnswer(' NO_ANSWER\n')).toBe(true)
    expect(isNoAnswer('I think NO_ANSWER')).toBe(true)
    expect(isNoAnswer('No, the app is free.')).toBe(false)
  })

  it('finds a translated marker only as the whole reply', () => {
    expect(isNoAnswer('Немаї відповіді')).toBe(true)
    expect(isNoAnswer('**Немає відповіді.**')).toBe(true)
    expect(isNoAnswer('Нет ответа')).toBe(true)
    expect(isNoAnswer('Немає відповіді від реєстру: спробуйте пізніше.')).toBe(false)
  })

  it.each([
    'Немає інформації про відкликання авто у наданих документах.',
    'На жаль, у мене немає інформації про це.',
    'Документи не містять відповіді на це питання.',
    'Нет информации о штрафах.',
    "I don't have information about fines.",
    'The provided documents do not mention recalls. Try the search page.'
  ])('finds a refusal written as a sentence: %s', reply => {
    expect(isNoAnswer(reply)).toBe(true)
  })

  it.each([
    'Які документи потрібні, залежить від операції.',
    'Ні, застосунок не показує інформацію про власника.',
    'Yes. There is no information about owners.',
    'A recall is a campaign to fix a defect.'
  ])('keeps a real answer: %s', reply => {
    expect(isNoAnswer(reply)).toBe(false)
  })
})

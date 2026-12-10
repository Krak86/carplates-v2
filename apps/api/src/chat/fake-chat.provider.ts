import type { ChatEvent, ChatRequest } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'

const WORD_DELAY_MS = 60

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise(resolve => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(done, ms)
    signal.addEventListener('abort', done, { once: true })
    function done(): void {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
  })

/**
 * Dev stand-in (`AI_CHAT_FAKE=true`): streams the question back word by word so the stream, the drawer and the error
 * states can be built without a key. Magic questions: `!rate`, `!fail`, `!budget` raise that error, `!tool` shows a
 * tool round and a source chip.
 */
export class FakeChatProvider implements ChatProvider {
  async *stream(request: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent> {
    const question = request.messages[request.messages.length - 1]?.content ?? ''
    if (question.startsWith('!rate')) throw new ChatUpstreamError('rate')
    if (question.startsWith('!fail')) throw new ChatUpstreamError('unavailable')
    if (question.startsWith('!budget')) throw new ChatUpstreamError('budget')

    if (question.startsWith('!tool')) {
      yield { type: 'tool_start', name: 'lookup_plate' }
      await sleep(300, signal)
      yield { type: 'tool_end', name: 'lookup_plate' }
    }
    for (const word of `You asked (${request.lang}): ${question}`.split(' ')) {
      if (signal.aborted) return
      yield { type: 'token', text: `${word} ` }
      await sleep(WORD_DELAY_MS, signal)
    }
    if (question.startsWith('!tool')) yield { type: 'sources', sources: [{ title: 'About', url: '/about' }] }
  }
}

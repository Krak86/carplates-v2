import type { ChatEvent, ChatRequest } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'

const WORD_DELAY_MS = 60
/** How long the first model "thinks" before the colleague joins. */
const SWITCH_DELAY_MS = 2000

const LOCAL = { type: 'model', kind: 'local', name: 'Gemma 4 E2B' } as const
const CLOUD = { type: 'model', kind: 'cloud', name: 'gemini-fake' } as const

type ModelEvent = Extract<ChatEvent, { type: 'model' }>
type Script = { first?: ModelEvent; then?: ModelEvent }

/** Magic questions for the chip and the handover (docs/local-llm-plan.md); anything else is a plain cloud answer. */
const SCRIPTS: Record<string, Script> = {
  '!local': { first: LOCAL },
  '!slow': { first: LOCAL, then: { ...CLOUD, fallback: 'slow' } },
  '!notfound': { first: LOCAL, then: { ...CLOUD, fallback: 'not_found' } },
  '!live': { then: { ...CLOUD, fallback: 'live_data' } },
  '!down': { first: CLOUD, then: { ...LOCAL, fallback: 'unavailable' } },
  '!limit': { first: CLOUD, then: { ...LOCAL, fallback: 'budget' } },
  '!fixed': { first: LOCAL }
}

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
 * tool round and a source chip. Model events: `SCRIPTS` above (`!fixed` then replies with a text no model wrote).
 */
export class FakeChatProvider implements ChatProvider {
  async *stream(request: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent> {
    const question = request.messages[request.messages.length - 1]?.content ?? ''
    if (question.startsWith('!rate')) throw new ChatUpstreamError('rate')
    if (question.startsWith('!fail')) throw new ChatUpstreamError('unavailable')
    if (question.startsWith('!budget')) throw new ChatUpstreamError('budget')

    const word0 = question.split(' ')[0] ?? ''
    const script: Script = SCRIPTS[word0] ?? { first: CLOUD }
    if (script.first) yield script.first
    if (script.then) {
      // A direct handover (no first model) switches almost at once.
      await sleep(script.first ? SWITCH_DELAY_MS : WORD_DELAY_MS, signal)
      yield script.then
      await sleep(SWITCH_DELAY_MS, signal)
    }
    if (word0 === '!fixed') {
      await sleep(SWITCH_DELAY_MS, signal)
      yield { type: 'fixed_reply' }
    }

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

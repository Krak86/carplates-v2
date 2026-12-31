import { Logger } from '@nestjs/common'
import { buildLocalChatMessages, isNoAnswer, LOCAL_NO_ANSWER, mayBeNoAnswer } from '@carplates/ai'
import type { ChatEvent, ChatRequest } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { retrieve, sources } from './chat-retrieval.js'
import type { ChatRetrieval } from './chat-retrieval.js'
import { lastQuestion, topicLinks } from './chat-topics.js'
import type { ChatTrace } from './chat-trace.js'
import type { LocalLlmPort } from './local-llm-client.js'

export const LOCAL_MODEL_NAME = 'Gemma 4 E2B'
/** How long to wait for the first word when nobody can take over. */
export const LOCAL_LONG_WAIT_MS = 45_000

export type LocalFailure = 'slow' | 'busy' | 'unavailable' | 'not_found'

/** Always thrown before the first token, except `unavailable` for a stream that breaks midway. */
export class LocalChatError extends ChatUpstreamError {
  constructor(readonly reason: LocalFailure) {
    super('unavailable')
  }
}

/** `queue: false` = a busy model fails at once; otherwise the wait for it counts into `waitMs`. */
export type LocalStreamOptions = { waitMs?: number; queue?: boolean }

/** One holder at a time: the server has one slot and a few shared CPU cores. */
class Gate {
  private held = false
  private readonly waiting: (() => void)[] = []

  /** The release function, or null when the gate is busy (and `queue` is false, or `signal` aborted while waiting). */
  acquire(signal: AbortSignal, queue: boolean): Promise<(() => void) | null> {
    if (signal.aborted) return Promise.resolve(null)
    if (!this.held) {
      this.held = true
      return Promise.resolve(() => this.release())
    }
    if (!queue) return Promise.resolve(null)
    return new Promise(resolve => {
      const take = (): void => {
        signal.removeEventListener('abort', leave)
        resolve(() => this.release())
      }
      const leave = (): void => {
        this.waiting.splice(this.waiting.indexOf(take), 1)
        resolve(null)
      }
      this.waiting.push(take)
      signal.addEventListener('abort', leave, { once: true })
    })
  }

  private release(): void {
    const next = this.waiting.shift()
    if (next) next()
    else this.held = false
  }
}

/** Answers from the site's own texts with the small model on our server: no tools, no Google, no daily budget. */
export class LocalChatProvider implements ChatProvider {
  private readonly logger = new Logger(LocalChatProvider.name)
  private readonly gate = new Gate()

  constructor(
    private readonly port: LocalLlmPort,
    private readonly retrieval: ChatRetrieval
  ) {}

  async *stream(
    request: ChatRequest,
    signal: AbortSignal,
    trace?: ChatTrace,
    { waitMs = LOCAL_LONG_WAIT_MS, queue = true }: LocalStreamOptions = {}
  ): AsyncGenerator<ChatEvent> {
    const hits = await retrieve(this.retrieval, request, this.logger)
    if (signal.aborted) return
    if (trace) {
      trace.chunkIds = hits.map(h => h.docId)
      trace.distances = hits.map(h => h.distance)
    }
    if (hits.length === 0) throw new LocalChatError('not_found')

    const deadline = new AbortController()
    const timer = setTimeout(() => deadline.abort(), waitMs)
    const combined = AbortSignal.any([signal, deadline.signal])
    let release: (() => void) | null = null
    try {
      release = await this.gate.acquire(combined, queue)
      if (signal.aborted) return
      if (!release) throw new LocalChatError('busy')

      const messages = buildLocalChatMessages(request.messages, request.lang, hits)
      let held = ''
      let open = false
      for await (const piece of this.port.stream({ messages, signal: combined })) {
        clearTimeout(timer)
        if (signal.aborted) return
        if (open) {
          yield { type: 'token', text: piece }
          continue
        }
        held += piece
        if (held.includes(LOCAL_NO_ANSWER)) throw new LocalChatError('not_found')
        if (mayBeNoAnswer(held)) continue
        if (isNoAnswer(held)) throw new LocalChatError('not_found')
        open = true
        yield { type: 'token', text: held }
      }
      // The client ends quietly on an abort, so both have to be checked here.
      if (signal.aborted) return
      if (!open) {
        if (deadline.signal.aborted) throw new LocalChatError('slow')
        if (!held.trim()) throw new LocalChatError('unavailable')
        if (isNoAnswer(held)) throw new LocalChatError('not_found')
        yield { type: 'token', text: held }
      }
    } catch (error) {
      if (error instanceof LocalChatError) throw error
      if (signal.aborted) return
      throw new LocalChatError(deadline.signal.aborted ? 'slow' : 'unavailable')
    } finally {
      clearTimeout(timer)
      release?.()
    }

    const links = sources(hits, [], topicLinks(request.lang, lastQuestion(request)))
    if (links.length > 0) yield { type: 'sources', sources: links }
  }
}

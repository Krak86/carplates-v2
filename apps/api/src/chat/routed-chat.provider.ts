import { Logger } from '@nestjs/common'
import { findPlateOrVin } from '@carplates/shared'
import type { ChatEvent, ChatFallbackReason, ChatRequest } from '@carplates/shared'

import { fixedReply } from './chat-fixed-reply.js'
import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import type { ChatTrace } from './chat-trace.js'
import { lastQuestion, topicLinks } from './chat-topics.js'
import { LOCAL_LONG_WAIT_MS, LOCAL_MODEL_NAME, LocalChatError } from './local-chat.provider.js'
import type { LocalChatProvider, LocalFailure, LocalStreamOptions } from './local-chat.provider.js'

export const LOCAL_BREAKER_FAILURES = 3
export const LOCAL_BREAKER_MS = 5 * 60_000

type Cloud = { provider: ChatProvider; name: string }
type Local = Pick<LocalChatProvider, 'stream'>

/** One member per `AI_CHAT_MODE`; `local` cannot reach Google because it holds no cloud provider. */
export type RoutedChatOptions =
  | { mode: 'gemini'; cloud: Cloud }
  | { mode: 'local'; local: Local }
  | { mode: 'gemini_first'; cloud: Cloud; local: Local; localTimeoutMs: number }
  | { mode: 'local_first'; cloud: Cloud; local: Local; localTimeoutMs: number; now?: () => number }

type Turn = { request: ChatRequest; signal: AbortSignal; trace?: ChatTrace }

const cloudModel = (cloud: Cloud, fallback?: ChatFallbackReason): ChatEvent => ({
  type: 'model',
  kind: 'cloud',
  name: cloud.name,
  ...(fallback && { fallback })
})

const localModel = (fallback?: ChatFallbackReason): ChatEvent => ({
  type: 'model',
  kind: 'local',
  name: LOCAL_MODEL_NAME,
  ...(fallback && { fallback })
})

/**
 * Chooses who answers (docs/local-llm-plan.md "Modes"). A switch happens only before the first word or tool step is
 * shown; after that an error is passed on as it is.
 */
export class RoutedChatProvider implements ChatProvider {
  private readonly logger = new Logger(RoutedChatProvider.name)
  private localFailures = 0
  private skipLocalUntil = 0

  constructor(private readonly options: RoutedChatOptions) {}

  /** Whether a question can reach Google in this mode (the chat's privacy notice depends on it). */
  get usesGoogle(): boolean {
    return this.options.mode !== 'local'
  }

  get localModel(): string | undefined {
    return this.options.mode === 'gemini' ? undefined : LOCAL_MODEL_NAME
  }

  async *stream(request: ChatRequest, signal: AbortSignal, trace?: ChatTrace): AsyncGenerator<ChatEvent> {
    const turn = { request, signal, trace }
    const options = this.options
    if (options.mode === 'gemini') {
      yield cloudModel(options.cloud)
      yield* options.cloud.provider.stream(request, signal, trace)
      return
    }
    const found = findPlateOrVin(lastQuestion(request))

    if (options.mode === 'local') {
      if (found) yield* fixedReply(request.lang, found)
      else {
        yield localModel()
        yield* this.lastResort(options.local, turn)
      }
      return
    }

    if (options.mode === 'local_first') {
      const now = options.now ?? Date.now
      if (found) return yield* this.handOver(options.cloud, turn, 'live_data')
      if (now() < this.skipLocalUntil) return yield* this.handOver(options.cloud, turn, 'unavailable')
      yield localModel()
      const failure = yield* this.tryLocal(options.local, turn, { waitMs: options.localTimeoutMs, queue: false }, now)
      if (failure) yield* this.handOver(options.cloud, turn, failure === 'busy' ? 'unavailable' : failure)
      return
    }

    // gemini_first
    yield cloudModel(options.cloud)
    let shown = false
    try {
      for await (const event of options.cloud.provider.stream(request, signal, trace)) {
        shown = true
        yield event
      }
    } catch (error) {
      if (shown || signal.aborted) throw error
      this.warnUnexpected(error)
      if (found) yield* fixedReply(request.lang, found)
      else {
        const spent = error instanceof ChatUpstreamError && error.code === 'budget'
        yield localModel(spent ? 'budget' : 'unavailable')
        yield* this.lastResort(options.local, turn)
      }
    }
  }

  /** The local model with nobody after it: a longer wait, and what it cannot find gets the fixed reply. */
  private async *lastResort(local: Local, turn: Turn): AsyncGenerator<ChatEvent> {
    const failure = yield* this.tryLocal(local, turn, { waitMs: LOCAL_LONG_WAIT_MS, queue: true })
    if (failure === 'not_found')
      yield* fixedReply(turn.request.lang, null, topicLinks(turn.request.lang, lastQuestion(turn.request)))
    else if (failure) throw new ChatUpstreamError('unavailable')
  }

  /** Gemini takes over. Where only live data was missing, its failure still leaves the visitor a link. */
  private async *handOver(cloud: Cloud, turn: Turn, reason: ChatFallbackReason): AsyncGenerator<ChatEvent> {
    const { request, signal, trace } = turn
    yield cloudModel(cloud, reason)
    let shown = false
    try {
      for await (const event of cloud.provider.stream(request, signal, trace)) {
        shown = true
        yield event
      }
    } catch (error) {
      if (shown || signal.aborted || (reason !== 'live_data' && reason !== 'not_found')) throw error
      this.warnUnexpected(error)
      const question = lastQuestion(request)
      yield* fixedReply(request.lang, findPlateOrVin(question), topicLinks(request.lang, question))
    }
  }

  /**
   * Streams the local answer. Returns why there is none (nothing was shown), or null; an error after the first word is
   * thrown. Also counts the failures for the breaker, which only `local_first` reads.
   */
  private async *tryLocal(
    local: Local,
    { request, signal, trace }: Turn,
    options: LocalStreamOptions,
    now: () => number = Date.now
  ): AsyncGenerator<ChatEvent, LocalFailure | null> {
    let shown = false
    try {
      for await (const event of local.stream(request, signal, trace, options)) {
        shown = true
        this.localFailures = 0
        yield event
      }
      return null
    } catch (error) {
      if (!(error instanceof LocalChatError)) throw error
      if (error.reason === 'not_found') this.localFailures = 0
      else if (error.reason !== 'busy') {
        this.logger.warn(`local model ${error.reason}`)
        if (++this.localFailures >= LOCAL_BREAKER_FAILURES) this.skipLocalUntil = now() + LOCAL_BREAKER_MS
      }
      if (shown) throw error
      return error.reason
    }
  }

  private warnUnexpected(error: unknown): void {
    if (error instanceof ChatUpstreamError) return
    this.logger.error(`cloud model failed: ${error instanceof Error ? error.message : 'unknown'}`)
  }
}

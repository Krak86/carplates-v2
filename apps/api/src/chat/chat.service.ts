import { randomUUID } from 'node:crypto'
import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { isChatRegionBlocked } from '@carplates/shared'
import type { ChatEvent, ChatFeedback, ChatRequest, ChatStatus } from '@carplates/shared'

import { CHAT_PROVIDER, ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { ChatTraceService } from './chat-trace.service.js'
import { newTrace, recordModel } from './chat-trace.js'
import type { ChatTraceSink } from './chat-trace.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name)

  /** `provider` is null when the chat is not configured (status says `disabled`, POST answers 503). */
  constructor(
    @Inject(CHAT_PROVIDER) private readonly provider: ChatProvider | null,
    @Optional() @Inject(ChatTraceService) private readonly traces?: ChatTraceSink
  ) {}

  get configured(): boolean {
    return this.provider !== null
  }

  /** The region is checked first: a blocked visitor never learns whether the chat is configured. */
  status(country: string | undefined): ChatStatus {
    if (isChatRegionBlocked(country)) return { enabled: false, reason: 'region' }
    if (!this.provider) return { enabled: false, reason: 'disabled' }
    const { usesGoogle, localModel } = this.provider
    return { enabled: true, ...(usesGoogle === false && { google: false }), ...(localModel && { localModel }) }
  }

  /**
   * Feedback on one answer. An id that is not a UUID, an unknown or purged one, and "tracing is off" all answer the same
   * 404, so nothing about the stored rows leaks.
   */
  async feedback(id: string, body: ChatFeedback): Promise<void> {
    if (!UUID_RE.test(id) || !this.traces || !(await this.traces.feedback(id, body))) throw new NotFoundException()
  }

  /** Always ends with `done` or `error`, never throws (the stream has already started when it runs). */
  async *stream(request: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    if (!this.provider) {
      yield { type: 'error', code: 'unavailable' }
      return
    }
    const started = performance.now()
    const trace = newTrace(request.lang)
    const elapsed = (): number => Math.round(performance.now() - started)
    try {
      for await (const event of this.provider.stream(request, signal, trace)) {
        if (event.type === 'token' && trace.msFirstToken === null) trace.msFirstToken = elapsed()
        recordModel(trace, event)
        yield event
      }
      if (signal.aborted) return
      const answerId = this.traces ? randomUUID() : undefined
      trace.msDone = elapsed()
      if (this.traces && answerId) await this.traces.save(answerId, trace)
      yield answerId ? { type: 'done', answerId } : { type: 'done' }
    } catch (error) {
      if (signal.aborted) return
      const code = error instanceof ChatUpstreamError ? error.code : 'unavailable'
      if (!(error instanceof ChatUpstreamError)) {
        this.logger.error(`chat stream failed: ${error instanceof Error ? error.message : 'unknown'}`)
      }
      trace.errorCode = code
      trace.msDone = elapsed()
      if (this.traces) await this.traces.save(randomUUID(), trace)
      yield { type: 'error', code }
    }
  }
}

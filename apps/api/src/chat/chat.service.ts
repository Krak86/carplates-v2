import { Inject, Injectable, Logger } from '@nestjs/common'
import { isChatRegionBlocked } from '@carplates/shared'
import type { ChatEvent, ChatRequest, ChatStatus } from '@carplates/shared'

import { CHAT_PROVIDER, ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name)

  /** `provider` is null when the chat is not configured (status says `disabled`, POST answers 503). */
  constructor(@Inject(CHAT_PROVIDER) private readonly provider: ChatProvider | null) {}

  get configured(): boolean {
    return this.provider !== null
  }

  /** The region is checked first: a blocked visitor never learns whether the chat is configured. */
  status(country: string | undefined): ChatStatus {
    if (isChatRegionBlocked(country)) return { enabled: false, reason: 'region' }
    return this.provider ? { enabled: true } : { enabled: false, reason: 'disabled' }
  }

  /** Always ends with `done` or `error`, never throws (the stream has already started when it runs). */
  async *stream(request: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    if (!this.provider) {
      yield { type: 'error', code: 'unavailable' }
      return
    }
    try {
      yield* this.provider.stream(request, signal)
      if (!signal.aborted) yield { type: 'done' }
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ChatUpstreamError) {
        yield { type: 'error', code: error.code }
        return
      }
      this.logger.error(`chat stream failed: ${error instanceof Error ? error.message : 'unknown'}`)
      yield { type: 'error', code: 'unavailable' }
    }
  }
}

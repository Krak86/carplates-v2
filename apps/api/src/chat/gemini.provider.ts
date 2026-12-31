import { Logger } from '@nestjs/common'
import type { Content, Part } from '@google/genai'
import type { ChatEvent, ChatRequest, ChatSource } from '@carplates/shared'

import { buildSystemPrompt, toContents } from './chat-prompt.js'
import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { retrieve, sources } from './chat-retrieval.js'
import type { ChatRetrieval } from './chat-retrieval.js'
import { lastQuestion, topicLinks } from './chat-topics.js'
import type { ChatTrace } from './chat-trace.js'
import type { ChatToolResult } from './chat-tools.js'
import type { GeminiPort } from './gemini-client.js'
import type { ChatUsage } from './chat-budget.service.js'

export const CHAT_MAX_TOOL_ROUNDS = 3

/** What the provider needs from the rest of the app; the Nest services satisfy these structurally. */
export type ChatToolbox = {
  declarations: { name: string; description: string; parametersJsonSchema: Record<string, unknown> }[]
  run(name: string, args: unknown): Promise<ChatToolResult>
}
export type ChatBudget = {
  take(): Promise<boolean>
  record(usage: ChatUsage): Promise<void>
  recordError(code: 'rate' | 'unavailable' | 'budget'): Promise<void>
}

export type GeminiProviderOptions = { model: string; today?: () => string }

const isoToday = (): string => new Date().toISOString().slice(0, 10)

/** Answers from retrieved chunks plus at most `CHAT_MAX_TOOL_ROUNDS` rounds of tool calls. Stateless: the history comes from the client. */
export class GeminiChatProvider implements ChatProvider {
  private readonly logger = new Logger(GeminiChatProvider.name)

  constructor(
    private readonly port: GeminiPort,
    private readonly retrieval: ChatRetrieval,
    private readonly tools: ChatToolbox,
    private readonly budget: ChatBudget,
    private readonly options: GeminiProviderOptions
  ) {}

  async *stream(request: ChatRequest, signal: AbortSignal, trace?: ChatTrace): AsyncIterable<ChatEvent> {
    try {
      yield* this.run(request, signal, trace)
    } catch (error) {
      if (error instanceof ChatUpstreamError) await this.budget.recordError(error.code)
      throw error
    }
  }

  private async *run(request: ChatRequest, signal: AbortSignal, trace?: ChatTrace): AsyncGenerator<ChatEvent> {
    const hits = await retrieve(this.retrieval, request, this.logger)
    if (trace) {
      trace.chunkIds = hits.map(h => h.docId)
      trace.distances = hits.map(h => h.distance)
    }
    const topics = topicLinks(request.lang, lastQuestion(request))
    const system = buildSystemPrompt(request.lang, (this.options.today ?? isoToday)(), hits, topics)
    const contents = toContents(request.messages)
    const toolSources: ChatSource[] = []
    let toolCalls = 0
    await this.budget.record({ messages: 1 })

    for (let round = 0; round <= CHAT_MAX_TOOL_ROUNDS; round++) {
      if (!(await this.budget.take())) throw new ChatUpstreamError('budget')
      // The last round offers no tools, so the model has to answer with what it has.
      if (trace) trace.geminiCalls++
      const tools = round < CHAT_MAX_TOOL_ROUNDS ? this.tools.declarations : []
      const parts: Part[] = []
      let usage = { inputTokens: 0, outputTokens: 0 }
      for await (const chunk of this.port.stream({ model: this.options.model, system, contents, tools, signal })) {
        if (signal.aborted) return
        if (chunk.parts) parts.push(...chunk.parts)
        if (chunk.usage) usage = chunk.usage // cumulative: the last chunk carries the totals
        if (chunk.text) yield { type: 'token', text: chunk.text }
      }
      if (trace) {
        trace.tokensIn += usage.inputTokens
        trace.tokensOut += usage.outputTokens
      }
      await this.budget.record(usage)

      const calls = parts.flatMap(p => (p.functionCall?.name ? [p.functionCall] : []))
      if (calls.length === 0) break

      contents.push({ role: 'model', parts })
      const responses: Part[] = []
      for (const call of calls) {
        const name = call.name ?? ''
        yield { type: 'tool_start', name }
        toolCalls++
        const result = await this.runTool(name, call.args, trace)
        if (signal.aborted) return
        if (result.source && !toolSources.some(s => s.url === result.source?.url)) toolSources.push(result.source)
        responses.push({ functionResponse: { name, response: { output: result.data } } })
        yield { type: 'tool_end', name }
      }
      contents.push({ role: 'user', parts: responses } satisfies Content)
    }

    await this.budget.record({ toolCalls })
    const links = sources(hits, toolSources, topics)
    if (links.length > 0) yield { type: 'sources', sources: links }
  }

  /** A failed or slow tool is reported to the model as an error, so it can still answer; only the model call itself can fail the stream. */
  private async runTool(name: string, args: unknown, trace?: ChatTrace): Promise<ChatToolResult> {
    const started = performance.now()
    let ok = true
    try {
      return await this.tools.run(name, args)
    } catch (error) {
      ok = false
      this.logger.warn(`tool ${name} failed: ${error instanceof Error ? error.message : 'unknown'}`)
      return { data: { error: 'tool_failed' } }
    } finally {
      trace?.tools.push({ name, ms: Math.round(performance.now() - started), ok })
    }
  }
}

import { Logger } from '@nestjs/common'
import type { Content, Part } from '@google/genai'
import { SEMANTIC_LANGS, semanticSearchQuerySchema } from '@carplates/shared'
import type { ChatEvent, ChatRequest, ChatSource, SemanticHit, SemanticSearchResponse } from '@carplates/shared'

import { buildSystemPrompt, toContents } from './chat-prompt.js'
import { ChatUpstreamError } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import type { ChatTrace } from './chat-trace.js'
import type { ChatToolResult } from './chat-tools.js'
import type { GeminiPort } from './gemini-client.js'
import type { ChatUsage } from './chat-budget.service.js'

export const CHAT_RETRIEVAL_LIMIT = 4
export const CHAT_MAX_TOOL_ROUNDS = 3
export const CHAT_MOT_HITS = 2
const MAX_RETRIEVED_SOURCES = 3
const MAX_SOURCES = 5

/** What the provider needs from the rest of the app; the Nest services satisfy these structurally. */
export type ChatRetrieval = {
  search(query: ReturnType<typeof semanticSearchQuerySchema.parse>): Promise<SemanticSearchResponse>
}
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
    const hits = await this.retrieve(request)
    if (trace) {
      trace.chunkIds = hits.map(h => h.docId)
      trace.distances = hits.map(h => h.distance)
    }
    const system = buildSystemPrompt(request.lang, (this.options.today ?? isoToday)(), hits)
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
    const sources = this.sources(hits, toolSources)
    if (sources.length > 0) yield { type: 'sources', sources }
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

  /**
   * Top chunks of the last question: the general sources plus, in parallel, the UK MOT common-faults search (`source: 'mot'`),
   * which only answers when the text names a known model, so a fault question about a model reaches its fault document.
   * MOT hits go first (at most `CHAT_MOT_HITS`), the rest is filled from the general hits. A weak result (`miss`) is dropped;
   * a failing search must not stop the chat.
   */
  private async retrieve(request: ChatRequest): Promise<SemanticHit[]> {
    const question = request.messages[request.messages.length - 1]?.content ?? ''
    const lang = SEMANTIC_LANGS.find(l => l === request.lang) ?? 'en'
    const [general, mot] = await Promise.all([
      this.search({ q: question, lang, limit: CHAT_RETRIEVAL_LIMIT }),
      this.search({ q: question, lang, limit: CHAT_MOT_HITS, source: 'mot' })
    ])
    const out = mot.slice(0, CHAT_MOT_HITS)
    for (const hit of general) {
      if (out.length >= CHAT_RETRIEVAL_LIMIT) break
      if (!out.some(h => h.docId === hit.docId)) out.push(hit)
    }
    return out
  }

  private async search(query: unknown): Promise<SemanticHit[]> {
    try {
      const result = await this.retrieval.search(semanticSearchQuerySchema.parse(query))
      return result.miss ? [] : result.hits
    } catch (error) {
      this.logger.warn(`retrieval failed: ${error instanceof Error ? error.message : 'unknown'}`)
      return []
    }
  }

  /** Tool links first (the record the answer is about), then the retrieved pages in retrieval order; internal links only, no duplicates. */
  private sources(hits: readonly SemanticHit[], fromTools: readonly ChatSource[]): ChatSource[] {
    const out: ChatSource[] = [...fromTools]
    let retrieved = 0
    for (const hit of hits) {
      if (retrieved >= MAX_RETRIEVED_SOURCES) break
      if (!hit.url?.startsWith('/') || out.some(s => s.url === hit.url)) continue
      out.push({ title: hit.title.slice(0, 200), url: hit.url })
      retrieved++
    }
    return out.slice(0, MAX_SOURCES)
  }
}

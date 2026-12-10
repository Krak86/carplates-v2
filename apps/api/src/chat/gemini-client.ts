import { ApiError, GoogleGenAI } from '@google/genai'
import type { Content, FunctionDeclaration, Part } from '@google/genai'
import type { ChatErrorCode } from '@carplates/shared'

import { ChatUpstreamError } from './chat-provider.js'

export type GeminiRequest = {
  model: string
  system: string
  contents: Content[]
  tools: FunctionDeclaration[]
  signal: AbortSignal
}

/** One streamed piece: the text to show, the raw parts to hand back (thought signatures included) and, last, the token counts. */
export type GeminiChunk = { text?: string; parts?: Part[]; usage?: { inputTokens: number; outputTokens: number } }

/** The only thing the provider needs from the SDK, so tests can replace it. */
export type GeminiPort = { stream(request: GeminiRequest): AsyncIterable<GeminiChunk> }

const MAX_OUTPUT_TOKENS = 1024

/** 429 = our project's rate or daily quota, anything else (5xx, 400, network, timeout) = unavailable. The message may name the key, so it is never logged. */
export function mapGeminiError(error: unknown): ChatErrorCode {
  return error instanceof ApiError && error.status === 429 ? 'rate' : 'unavailable'
}

export function createGeminiPort(apiKey: string): GeminiPort {
  const ai = new GoogleGenAI({ apiKey })
  return {
    async *stream({ model, system, contents, tools, signal }): AsyncGenerator<GeminiChunk> {
      try {
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            abortSignal: signal,
            systemInstruction: system,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            ...(tools.length > 0 ? { tools: [{ functionDeclarations: tools }] } : {})
          }
        })
        for await (const chunk of stream) {
          const parts = chunk.candidates?.[0]?.content?.parts ?? []
          const text = parts
            .filter(p => !p.thought && typeof p.text === 'string')
            .map(p => p.text)
            .join('')
          const meta = chunk.usageMetadata
          yield {
            ...(text ? { text } : {}),
            parts,
            ...(meta
              ? {
                  usage: {
                    inputTokens: meta.promptTokenCount ?? 0,
                    outputTokens: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0)
                  }
                }
              : {})
          }
        }
      } catch (error) {
        if (signal.aborted) return
        throw new ChatUpstreamError(mapGeminiError(error))
      }
    }
  }
}

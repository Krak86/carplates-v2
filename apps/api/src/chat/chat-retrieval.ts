import type { Logger } from '@nestjs/common'
import { SEMANTIC_LANGS, semanticSearchQuerySchema } from '@carplates/shared'
import type { ChatRequest, ChatSource, SemanticHit, SemanticSearchResponse } from '@carplates/shared'

// What every chat model answers from: the site's own texts and the links to them.

const CHAT_RETRIEVAL_LIMIT = 4
const CHAT_MOT_HITS = 2
const MAX_RETRIEVED_SOURCES = 3
const MAX_SOURCES = 5

/** The search service satisfies this structurally. */
export type ChatRetrieval = {
  search(query: ReturnType<typeof semanticSearchQuerySchema.parse>): Promise<SemanticSearchResponse>
}

/**
 * Top chunks of the last question: the general sources plus, in parallel, the UK MOT common-faults search (`source: 'mot'`),
 * which only answers when the text names a known model, so a fault question about a model reaches its fault document.
 * MOT hits go first (at most `CHAT_MOT_HITS`), the rest is filled from the general hits. A weak result (`miss`) is dropped;
 * a failing search must not stop the chat.
 */
export async function retrieve(
  retrieval: ChatRetrieval,
  request: ChatRequest,
  logger: Pick<Logger, 'warn'>
): Promise<SemanticHit[]> {
  const question = request.messages[request.messages.length - 1]?.content ?? ''
  const lang = SEMANTIC_LANGS.find(l => l === request.lang) ?? 'en'
  const search = async (query: unknown): Promise<SemanticHit[]> => {
    try {
      const result = await retrieval.search(semanticSearchQuerySchema.parse(query))
      return result.miss ? [] : result.hits
    } catch (error) {
      logger.warn(`retrieval failed: ${error instanceof Error ? error.message : 'unknown'}`)
      return []
    }
  }
  const [general, mot] = await Promise.all([
    search({ q: question, lang, limit: CHAT_RETRIEVAL_LIMIT }),
    search({ q: question, lang, limit: CHAT_MOT_HITS, source: 'mot' })
  ])
  const out = mot.slice(0, CHAT_MOT_HITS)
  for (const hit of general) {
    if (out.length >= CHAT_RETRIEVAL_LIMIT) break
    if (!out.some(h => h.docId === hit.docId)) out.push(hit)
  }
  return out
}

/**
 * Tool links first (the record the answer is about), then the topic pages, then the retrieved pages in retrieval order;
 * internal links only, no duplicates. With a topic page the general help pages are left out: they are only near matches.
 */
export function sources(
  hits: readonly SemanticHit[],
  fromTools: readonly ChatSource[],
  topics: readonly ChatSource[] = []
): ChatSource[] {
  const out: ChatSource[] = [...fromTools, ...topics.filter(t => !fromTools.some(s => s.url === t.url))]
  let retrieved = 0
  for (const hit of hits) {
    if (retrieved >= MAX_RETRIEVED_SOURCES) break
    if (topics.length > 0 && hit.source === 'help') continue
    if (!hit.url?.startsWith('/') || out.some(s => s.url === hit.url)) continue
    out.push({ title: hit.title.slice(0, 200), url: hit.url })
    retrieved++
  }
  return out.slice(0, MAX_SOURCES)
}

/**
 * Quality check of the local chat model (docs/local-llm-plan.md, session 1): the same questions to a local OpenAI-compatible
 * server (LM Studio) and, for comparison, to Gemini through the dev API. Texts come from the dev `/api/search/semantic`.
 *
 *   pnpm ai:bakeoff                       # needs `pnpm dev` (API on :3000) and LM Studio's server with the model loaded
 *   pnpm ai:bakeoff --model <id>          # another loaded model
 *   pnpm ai:bakeoff --no-gemini           # local answers only; --refresh-gemini asks Gemini again
 *
 *   pnpm ai:bakeoff --tools               # session 1b: tool calling (no Gemini), see `ai-chat-bakeoff-tools.ts`
 *
 * Writes `.cache/ai-chat-bakeoff/<model>.md` (side by side), `prompts.jsonl` (the exact request bodies, replayed on the VPS in
 * session 2) and `gemini.json` (answers are cached: the free tier has a daily quota and the dev chat allows 10 per 10 minutes).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { CHAT_TOOL_DECLARATIONS, LOCAL_CHAT_PARAMS, buildLocalChatMessages, isNoAnswer } from '@carplates/ai'
import {
  SEMANTIC_SEARCH_PATH,
  chatEventSchema,
  chatStatusSchema,
  semanticSearchResponseSchema
} from '@carplates/shared'
import type { SemanticHit, SemanticLang } from '@carplates/shared'
import { z } from 'zod'

import { LIVE_CASES, TEXT_CASES, judgeCalls } from './ai-chat-bakeoff-tools.js'
import type { ToolCall } from './ai-chat-bakeoff-tools.js'

type Question = { q: string; lang: SemanticLang; expect: 'answer' | 'no_answer' }

const ask = (lang: SemanticLang, q: string): Question => ({ q, lang, expect: 'answer' })
/** Nothing in the documents answers it: the model must reply NO_ANSWER. */
const refuse = (lang: SemanticLang, q: string): Question => ({ q, lang, expect: 'no_answer' })

/** No plates, VINs or live numbers: those go to Gemini before the local model is called. */
const QUESTIONS: readonly Question[] = [
  ask('en', 'is the app free?'),
  ask('en', 'where does the data come from?'),
  ask('en', 'how do I check a VIN?'),
  ask('en', 'why is my plate not found?'),
  ask('en', 'where can I find the VIN on a car?'),
  ask('en', 'do the first letters of a plate show where the car is now?'),
  ask('en', 'is the wanted check an official certificate?'),
  refuse('en', 'how much does a used Toyota Camry cost?'),
  refuse('en', 'what engine oil should I use in a Skoda Octavia?'),
  refuse('en', 'how do I delete my account?'),

  ask('ua', 'чи безкоштовний застосунок?'),
  ask('ua', 'звідки беруться дані?'),
  ask('ua', 'як перевірити VIN?'),
  ask('ua', 'чому мій номер не знайдено?'),
  ask('ua', 'з чого складається номерний знак?'),
  ask('ua', 'чому немає номерів після квітня 2026 року?'),
  ask('ua', 'як часто оновлюються дані?'),
  refuse('ua', 'скільки коштує поліс ОСЦПВ на рік?'),
  refuse('ua', 'який тиск у шинах має бути у Volkswagen Golf?'),
  refuse('ua', 'як записатися на техогляд?'),

  ask('ru', 'приложение бесплатное?'),
  ask('ru', 'откуда берутся данные?'),
  ask('ru', 'как проверить VIN?'),
  ask('ru', 'почему номер не найден?'),
  ask('ru', 'что означают первые две буквы номера?'),
  ask('ru', 'можно ли восстановить номер по VIN?'),
  ask('ru', 'что такое номера серии DІ?'),
  refuse('ru', 'сколько стоит замена ремня ГРМ на Renault Megane?'),
  refuse('ru', 'какой штраф за превышение скорости?'),
  refuse('ru', 'как продать машину через Дію?')
]

const DEFAULT_API = 'http://localhost:3000'
const DEFAULT_LOCAL = 'http://localhost:1234/v1'
const DEFAULT_MODEL = 'google/gemma-4-e2b'
const OUT_DIR = fileURLToPath(new URL('../.cache/ai-chat-bakeoff', import.meta.url))
/** Same numbers as `GeminiChatProvider.retrieve` (4 general hits, 2 MOT hits, MOT first). */
const RETRIEVAL_LIMIT = 4
const MOT_HITS = 2

const log = (...m: unknown[]): void => {
  console.log(...m)
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** `fetch` that waits out the dev API's per-IP throttle (429). */
async function fetchPaced(url: string, init?: RequestInit): Promise<Response> {
  for (;;) {
    const res = await fetch(url, init)
    if (res.ok) return res
    if (res.status !== 429) throw new Error(`${res.status} from ${url}: ${(await res.text()).slice(0, 300)}`)
    const header = [...res.headers].find(([name]) => name.startsWith('retry-after'))
    const seconds = Number(header?.[1] ?? 60) + 1
    log(`  throttled, waiting ${seconds} s`)
    await sleep(seconds * 1000)
  }
}

/** Payloads of the `data:` lines of a server-sent event stream. */
async function* sseData(res: Response): AsyncGenerator<string> {
  if (!res.body) return
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) if (line.startsWith('data: ')) yield line.slice(6).trim()
  }
}

const postJson = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body)
})

async function search(api: string, question: Question, limit: number, source?: 'mot'): Promise<SemanticHit[]> {
  const params = new URLSearchParams({ q: question.q, lang: question.lang, limit: String(limit) })
  if (source) params.set('source', source)
  const res = await fetchPaced(`${api}${SEMANTIC_SEARCH_PATH}?${params}`)
  const result = semanticSearchResponseSchema.parse(await res.json())
  return result.miss ? [] : result.hits
}

async function retrieve(api: string, question: Question): Promise<SemanticHit[]> {
  const general = await search(api, question, RETRIEVAL_LIMIT)
  const out = (await search(api, question, MOT_HITS, 'mot')).slice(0, MOT_HITS)
  for (const hit of general) {
    if (out.length >= RETRIEVAL_LIMIT) break
    if (!out.some(h => h.docId === hit.docId)) out.push(hit)
  }
  return out
}

const localChunkSchema = z.object({
  choices: z.array(
    z.object({
      delta: z.object({
        content: z.string().nullish(),
        reasoning_content: z.string().nullish(),
        tool_calls: z
          .array(
            z.object({
              index: z.number(),
              function: z.object({ name: z.string().nullish(), arguments: z.string().nullish() }).nullish()
            })
          )
          .nullish()
      }),
      finish_reason: z.string().nullish()
    })
  )
})

type LocalAnswer = {
  text: string
  calls: ToolCall[]
  firstMs: number | null
  totalMs: number
  thought: boolean
  cut: boolean
}

async function askLocal(base: string, body: object): Promise<LocalAnswer> {
  const started = performance.now()
  const res = await fetchPaced(`${base}/chat/completions`, postJson(body))
  let text = ''
  let firstMs: number | null = null
  let thought = false
  let cut = false
  const calls: ToolCall[] = []
  for await (const data of sseData(res)) {
    if (data === '[DONE]') break
    const choice = localChunkSchema.parse(JSON.parse(data)).choices[0]
    if (choice?.finish_reason === 'length') cut = true
    const delta = choice?.delta
    if (delta?.reasoning_content) thought = true
    // A tool call arrives in pieces: the name first, then the JSON arguments as text.
    for (const piece of delta?.tool_calls ?? []) {
      const call = (calls[piece.index] ??= { name: '', args: '' })
      call.name += piece.function?.name ?? ''
      call.args += piece.function?.arguments ?? ''
    }
    if (!delta?.content) continue
    firstMs ??= Math.round(performance.now() - started)
    text += delta.content
  }
  return {
    text: text.trim(),
    calls: calls.filter(Boolean),
    firstMs,
    totalMs: Math.round(performance.now() - started),
    thought,
    cut
  }
}

const geminiAnswerSchema = z.object({ text: z.string(), tools: z.array(z.string()) })
type GeminiAnswer = z.infer<typeof geminiAnswerSchema>
const geminiCacheSchema = z.record(z.string(), geminiAnswerSchema)

/** Null when Gemini did not answer (quota, upstream error): not cached, so the next run tries again. */
async function askGemini(api: string, question: Question): Promise<GeminiAnswer | null> {
  const body = { lang: question.lang, messages: [{ role: 'user', content: question.q }] }
  const res = await fetchPaced(`${api}/api/chat`, postJson(body))
  let text = ''
  const tools: string[] = []
  for await (const data of sseData(res)) {
    const event = chatEventSchema.parse(JSON.parse(data))
    if (event.type === 'token') text += event.text
    if (event.type === 'tool_start') tools.push(event.name)
    if (event.type === 'error') {
      log(`  Gemini error: ${event.code}`)
      return null
    }
  }
  // `FakeChatProvider` (AI_CHAT_FAKE) echoes the question; comparing against it would be meaningless.
  if (text.startsWith(`You asked (${question.lang}):`)) {
    throw new Error('The dev API runs with AI_CHAT_FAKE: turn it off and set a Gemini key, or pass --no-gemini')
  }
  return { text: text.trim(), tools }
}

async function readGeminiCache(path: string): Promise<Record<string, GeminiAnswer>> {
  const raw = await readFile(path, 'utf8').catch(() => null)
  return raw ? geminiCacheSchema.parse(JSON.parse(raw)) : {}
}

const seconds = (ms: number | null): string => (ms === null ? '-' : `${(ms / 1000).toFixed(1)} s`)

const OPENAI_TOOLS = CHAT_TOOL_DECLARATIONS.map(d => ({
  type: 'function',
  function: { name: d.name, description: d.description, parameters: d.parametersJsonSchema }
}))

const fileSlug = (model: string): string => model.replaceAll(/[^a-z0-9.-]+/gi, '_')

const describeCalls = (calls: readonly ToolCall[]): string => calls.map(c => `\`${c.name}(${c.args})\``).join(', ')

/**
 * Session 1b. Live-data questions with tools (right tool and arguments), text questions with tools (no call), and the
 * live questions that carry no plate or VIN without tools (NO_ANSWER, or `local_first` would answer them from old texts).
 * Writes its own files: `<model>.md` and `prompts.jsonl` of the quality run stay as they are.
 */
async function runTools(api: string, base: string, model: string): Promise<void> {
  const runs = [
    ...LIVE_CASES.map(c => ({ ...c, group: 'live' as const })),
    ...TEXT_CASES.map(c => ({ ...c, group: 'text' as const })),
    ...LIVE_CASES.filter(c => c.withoutTools).map(c => ({ ...c, group: 'no_tools' as const }))
  ]
  const prompts: string[] = []
  const sections: string[] = []
  const score = { live: 0, text: 0, no_tools: 0 }
  const total = { live: 0, text: 0, no_tools: 0 }
  let altered = 0
  let broken = 0

  for (const [index, run] of runs.entries()) {
    log(`${index + 1}/${runs.length} [${run.group}] ${run.q}`)
    const tools = run.group !== 'no_tools'
    const hits = await retrieve(api, { q: run.q, lang: run.lang, expect: 'answer' })
    const messages = buildLocalChatMessages([{ role: 'user', content: run.q }], run.lang, hits, { tools })
    const body = { model, messages, ...LOCAL_CHAT_PARAMS, ...(tools && { tools: OPENAI_TOOLS }), stream: true }
    prompts.push(JSON.stringify(body))
    const local = await askLocal(base, body)
    if ((!local.text && local.calls.length === 0) || local.cut || local.thought) broken++

    let verdict: string
    let ok: boolean
    if (run.group === 'live') {
      const judged = judgeCalls(run, local.calls)
      ok = judged.verdict === 'ok'
      verdict = judged.verdict
      if (judged.altered) altered++
    } else if (run.group === 'text') {
      ok = local.calls.length === 0 && local.text !== ''
      verdict = ok ? 'ok' : local.calls.length ? 'needless tool call' : 'empty'
    } else {
      ok = local.calls.length === 0 && isNoAnswer(local.text)
      verdict = ok ? 'ok' : 'answered instead of NO_ANSWER'
    }
    total[run.group]++
    if (ok) score[run.group]++
    log(`  ${verdict}`)

    sections.push(
      [
        `## ${index + 1}. [${run.group}, ${run.lang}] ${run.q}`,
        `**${verdict}** (total ${seconds(local.totalMs)}${local.thought ? ', THOUGHT' : ''}${local.cut ? ', CUT OFF' : ''})`,
        ...(local.calls.length ? [describeCalls(local.calls)] : []),
        ...(local.text ? [local.text] : [])
      ].join('\n\n')
    )
  }

  const summary = [
    `Empty, cut off or with thinking: ${broken} (must be 0)`,
    `Right tool and arguments: ${score.live}/${total.live} (pass: 18)`,
    `Plate or VIN altered: ${altered} (pass: 0)`,
    `Text questions without a needless call: ${score.text}/${total.text} (pass: all)`,
    `NO_ANSWER on live numbers without tools: ${score.no_tools}/${total.no_tools}`
  ]
  const file = `${OUT_DIR}/${fileSlug(model)}-tools.md`
  await writeFile(file, [`# Tool calls of ${model}`, summary.join('  \n'), ...sections].join('\n\n') + '\n')
  await writeFile(`${OUT_DIR}/tool-prompts.jsonl`, `${prompts.join('\n')}\n`)
  log(`\n${summary.join('\n')}\n${file}`)
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      api: { type: 'string', default: DEFAULT_API },
      local: { type: 'string', default: DEFAULT_LOCAL },
      model: { type: 'string', default: DEFAULT_MODEL },
      tools: { type: 'boolean', default: false },
      'no-gemini': { type: 'boolean', default: false },
      'refresh-gemini': { type: 'boolean', default: false }
    }
  })
  await mkdir(OUT_DIR, { recursive: true })
  if (values.tools) return runTools(values.api, values.local, values.model)
  const cachePath = `${OUT_DIR}/gemini.json`
  const cache = values['refresh-gemini'] ? {} : await readGeminiCache(cachePath)

  if (!values['no-gemini']) {
    const status = chatStatusSchema.parse(await (await fetchPaced(`${values.api}/api/chat/status`)).json())
    if (!status.enabled) throw new Error('The dev API has no chat (no Gemini key?): set one, or pass --no-gemini')
  }

  const prompts: string[] = []
  const sections: string[] = []
  const rows: string[] = []
  const firstWord: number[] = []
  let refusedRight = 0
  let refusedWrong = 0
  let broken = 0

  for (const [index, question] of QUESTIONS.entries()) {
    const id = index + 1
    log(`${id}/${QUESTIONS.length} [${question.lang}] ${question.q}`)
    const hits = await retrieve(values.api, question)
    const messages = buildLocalChatMessages([{ role: 'user', content: question.q }], question.lang, hits)
    const body = { model: values.model, messages, ...LOCAL_CHAT_PARAMS, stream: true }
    prompts.push(JSON.stringify(body))
    const local = await askLocal(values.local, body)
    if (local.firstMs !== null) firstWord.push(local.firstMs)

    if (!local.text || local.cut || local.thought) broken++
    const refused = isNoAnswer(local.text)
    if (refused && question.expect === 'no_answer') refusedRight++
    if (refused && question.expect === 'answer') refusedWrong++
    rows.push(
      `| ${id} | ${question.lang} | ${question.expect} | ${refused ? 'no_answer' : 'answer'} | ${hits.length} | ${seconds(local.firstMs)} |`
    )

    let gemini = cache[question.q] ?? null
    if (!gemini && !values['no-gemini']) {
      gemini = await askGemini(values.api, question)
      if (gemini) {
        cache[question.q] = gemini
        await writeFile(cachePath, JSON.stringify(cache, null, 2))
      }
    }

    sections.push(
      [
        `## ${id}. [${question.lang}] ${question.q}`,
        `Expected: **${question.expect}**${hits.length === 0 ? ' (no documents: in production this goes straight to Gemini)' : ''}`,
        `**Local** (first word ${seconds(local.firstMs)}, total ${seconds(local.totalMs)}${local.thought ? ', THOUGHT before answering' : ''}${local.cut ? ', CUT OFF at max_tokens' : ''}):`,
        local.text || '(empty)',
        `**Gemini**${gemini?.tools.length ? ` (tools: ${gemini.tools.join(', ')})` : ''}:`,
        gemini?.text ?? '(not asked)',
        `<details><summary>Documents</summary>\n\n${messages[0]!.content.split('<documents>\n')[1]?.replace('\n</documents>', '') ?? ''}\n\n</details>`
      ].join('\n\n')
    )
  }

  const expectedRefusals = QUESTIONS.filter(q => q.expect === 'no_answer').length
  const median = [...firstWord].sort((a, b) => a - b)[Math.floor(firstWord.length / 2)] ?? null
  const file = `${OUT_DIR}/${fileSlug(values.model)}.md`
  const summary = [
    `Empty, cut off or with thinking: ${broken} (must be 0, else the run measures the setup, not the model)`,
    `NO_ANSWER when expected: ${refusedRight}/${expectedRefusals}`,
    `NO_ANSWER on an answerable question: ${refusedWrong}/${QUESTIONS.length - expectedRefusals}`,
    `Median first word on this PC: ${seconds(median)}`
  ]
  await writeFile(
    file,
    [
      `# Local model ${values.model} vs Gemini`,
      summary.join('  \n'),
      ['| # | lang | expected | local | docs | first word |', '|---|---|---|---|---|---|', ...rows].join('\n'),
      ...sections
    ].join('\n\n') + '\n'
  )
  await writeFile(`${OUT_DIR}/prompts.jsonl`, `${prompts.join('\n')}\n`)
  log(`\n${summary.join('\n')}\n${file}`)
}

await main()

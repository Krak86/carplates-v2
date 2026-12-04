/**
 * Pure markdown chunker for the AI corpus (docs/ai-chat-plan.md section 4). No I/O, no model: it only cuts text.
 *
 * Sections start at a markdown heading or at a law article line ("Стаття 12.", "Article 5"). A section that fits is one chunk;
 * a longer one is packed from paragraphs, then lines, then sentences, then words, and each later chunk repeats the tail of the
 * previous one (overlap) so a sentence cut at the border stays findable. Every chunk starts with its heading path.
 *
 * Size: multilingual-e5-small reads at most 512 tokens and silently truncates the rest, so the default is 400 (not the
 * "~800" of the first plan). Tokens are estimated from characters, 3 per token: conservative for Cyrillic.
 */

export type Chunk = {
  /** Heading path of the section ("Title / Sub heading"), empty before the first heading. */
  heading: string
  /** Heading path + body, the text that is embedded, hashed and shown as a snippet. */
  content: string
}

export type ChunkOptions = {
  maxTokens?: number
  overlapTokens?: number
}

export const CHARS_PER_TOKEN = 3
export const DEFAULT_MAX_TOKENS = 400
export const DEFAULT_OVERLAP_TOKENS = 50

const HEADING_RE = /^(#{1,6}) +(\S.*)$/u
/** A law article line; short, so a sentence that merely starts with "Article 5 of ..." in a paragraph is not a heading. */
const ARTICLE_RE = /^(?:Стаття|Статья|Article)\s+\d+(?:[.-]\d+)*\.?(?:\s.*)?$/iu
const ARTICLE_MAX_CHARS = 120
const SEPARATORS = ['\n\n', '\n', '. ', ' '] as const

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN)
}

/** Drops the optional closing hashes of an ATX heading ("## Title ##") and trailing spaces. */
function trimHeading(text: string): string {
  let end = text.length
  while (end > 0 && (text[end - 1] === '#' || text[end - 1] === ' ' || text[end - 1] === '\t')) end--
  return text.slice(0, end)
}

type Section = { heading: string; lines: string[] }

function splitSections(markdown: string): Section[] {
  const sections: Section[] = []
  const stack: string[] = []
  let current: Section = { heading: '', lines: [] }
  const flush = (): void => {
    if (current.lines.some(l => l.trim() !== '')) sections.push(current)
  }
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const h = HEADING_RE.exec(line)
    const isArticle = !h && line.length <= ARTICLE_MAX_CHARS && ARTICLE_RE.test(line.trim())
    if (h) {
      flush()
      const level = h[1]!.length
      stack.length = level - 1
      stack[level - 1] = trimHeading(h[2]!)
      current = { heading: stack.filter(Boolean).join(' / '), lines: [] }
    } else if (isArticle) {
      flush()
      const base = stack.filter(Boolean).slice(0, 1)
      current = { heading: [...base, line.trim()].join(' / '), lines: [] }
    } else {
      current.lines.push(line)
    }
  }
  flush()
  return sections
}

/** Cuts `text` into pieces of at most `limit` chars on the coarsest separator that works, then packs neighbours back together. */
function pack(text: string, limit: number, depth = 0): string[] {
  if (text.length <= limit) return [text]
  const sep = SEPARATORS[depth]
  if (sep === undefined) {
    const out: string[] = []
    for (let i = 0; i < text.length; i += limit) out.push(text.slice(i, i + limit))
    return out
  }
  const pieces = text
    .split(sep)
    .filter(p => p.trim() !== '')
    .flatMap(p => pack(p, limit, depth + 1))
  const out: string[] = []
  let cur = ''
  for (const p of pieces) {
    if (cur === '') cur = p
    else if (cur.length + sep.length + p.length <= limit) cur += sep + p
    else {
      out.push(cur)
      cur = p
    }
  }
  if (cur !== '') out.push(cur)
  return out
}

/** The last ~`max` chars of `text`, starting at a word boundary. */
function tail(text: string, max: number): string {
  if (max <= 0 || text.length <= max) return max <= 0 ? '' : text
  const cut = text.slice(text.length - max)
  const space = cut.search(/\s/u)
  return (space >= 0 ? cut.slice(space) : cut).trim()
}

export function chunkMarkdown(markdown: string, options: ChunkOptions = {}): Chunk[] {
  const maxChars = (options.maxTokens ?? DEFAULT_MAX_TOKENS) * CHARS_PER_TOKEN
  const overlapChars = (options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS) * CHARS_PER_TOKEN
  if (overlapChars >= maxChars / 2) throw new Error('chunker: overlap must be under half of the chunk size')

  const chunks: Chunk[] = []
  for (const section of splitSections(markdown)) {
    const body = section.lines.join('\n').trim()
    const prefix = section.heading ? `${section.heading}\n\n` : ''
    const room = maxChars - prefix.length
    if (room < overlapChars * 2) throw new Error(`chunker: heading too long (${section.heading.length} chars)`)
    if (body.length <= room) {
      chunks.push({ heading: section.heading, content: prefix + body })
      continue
    }
    const parts = pack(body, room - overlapChars - 1) // -1: the newline between overlap and part
    parts.forEach((part, i) => {
      const lead = i === 0 ? '' : tail(parts[i - 1]!, overlapChars)
      chunks.push({ heading: section.heading, content: prefix + (lead ? `${lead}\n${part}` : part) })
    })
  }
  return chunks
}

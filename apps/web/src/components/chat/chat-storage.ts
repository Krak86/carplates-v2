import {
  CHAT_FALLBACK_REASONS,
  CHAT_MODEL_KINDS,
  CHAT_RATING_REASONS,
  CHAT_RATINGS,
  chatSourceSchema
} from '@carplates/shared'
import { z } from 'zod'

import { CHAT_STORED_CONVERSATIONS, CHAT_STORED_TURNS } from './helpers'
import type { ChatTurn } from './types'

const KEY = 'carplates.chat.conversations'
/** The single kept conversation of the first version; moved into the list on the first read. */
const LEGACY_KEY = 'carplates.chat.history'

const modelSchema = z.object({
  kind: z.enum(CHAT_MODEL_KINDS),
  name: z.string().max(100),
  fallback: z.enum(CHAT_FALLBACK_REASONS).optional()
})

const turnsSchema = z
  .array(
    z.object({
      role: z.enum(['user', 'assistant']),
      text: z.string(),
      sources: z.array(chatSourceSchema).max(5),
      // Feedback state of an answer (ids and enums only): a reopened chat shows the thumb, and the id lets a late citation click reach the same trace row.
      answerId: z.string().uuid().optional(),
      ms: z.number().int().nonnegative().optional(),
      rating: z.enum(CHAT_RATINGS).optional(),
      reason: z.enum(CHAT_RATING_REASONS).optional(),
      // Who answered, so a reopened chat shows the same chip and handover.
      model: modelSchema.optional(),
      asked: modelSchema.optional()
    })
  )
  .max(CHAT_STORED_TURNS)

const storedSchema = z
  .array(z.object({ id: z.string().min(1).max(40), updatedAt: z.number(), turns: turnsSchema }))
  .max(CHAT_STORED_CONVERSATIONS)

export type StoredChat = { id: string; updatedAt: number; turns: ChatTurn[] }

export const newChatId = (): string => crypto.randomUUID()

/** The list title: the first question, cut short. */
export function chatTitle(turns: readonly Pick<ChatTurn, 'role' | 'text'>[]): string {
  const first =
    turns
      .find(t => t.role === 'user')
      ?.text.trim()
      .replace(/\s+/g, ' ') ?? ''
  return first.length > 60 ? `${first.slice(0, 59)}…` : first
}

function write(list: readonly StoredChat[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(KEY)
    else {
      const plain = list.map(({ id, updatedAt, turns }) => ({
        id,
        updatedAt,
        turns: turns.map(({ role, text, sources, answerId, ms, rating, reason, model, asked }) => ({
          role,
          text,
          sources,
          answerId,
          ms,
          rating,
          reason,
          model,
          asked
        }))
      }))
      localStorage.setItem(KEY, JSON.stringify(plain))
    }
  } catch {
    // storage blocked or full: the conversation just is not kept
  }
}

/** Turns that are worth keeping: with text (an empty or stopped-before-any-token answer is not), the last few. */
const keepable = (turns: readonly ChatTurn[]): ChatTurn[] => turns.filter(t => t.text.trim()).slice(-CHAT_STORED_TURNS)

/** Every conversation kept on this device, newest first. Zod-validated; a bad value reads as empty. */
export function loadConversations(): StoredChat[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? storedSchema.safeParse(JSON.parse(raw)) : null
    const list = parsed?.success ? parsed.data.map(c => ({ ...c, turns: c.turns.map(t => ({ ...t, tools: [] })) })) : []
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy === null) return list.sort((a, b) => b.updatedAt - a.updatedAt)
    const old = turnsSchema.safeParse(JSON.parse(legacy))
    localStorage.removeItem(LEGACY_KEY)
    if (old.success && old.data.length > 0) {
      list.push({ id: newChatId(), updatedAt: Date.now(), turns: old.data.map(t => ({ ...t, tools: [] })) })
      write(list)
    }
    return list.sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

/** Creates or updates one conversation (it moves to the top); no text at all removes it. Keeps the newest few. */
export function saveConversation(id: string, turns: readonly ChatTurn[]): void {
  const keep = keepable(turns)
  const others = loadConversations().filter(c => c.id !== id)
  if (keep.length === 0) return write(others)
  write([{ id, updatedAt: Date.now(), turns: keep }, ...others].slice(0, CHAT_STORED_CONVERSATIONS))
}

export function deleteConversation(id: string): void {
  write(loadConversations().filter(c => c.id !== id))
}

export function clearConversations(): void {
  write([])
  try {
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // storage blocked
  }
}

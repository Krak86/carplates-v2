import { chatSourceSchema } from '@carplates/shared'
import { z } from 'zod'

import { CHAT_STORED_TURNS } from './helpers'
import type { ChatTurn } from './types'

const KEY = 'carplates.chat.history'

const storedSchema = z
  .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string(), sources: z.array(chatSourceSchema).max(5) }))
  .max(CHAT_STORED_TURNS)

/** A kept conversation, restored on the next open. Local to this device only (never sent anywhere until the next message). */
export function loadChatTurns(): ChatTurn[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? storedSchema.safeParse(JSON.parse(raw)) : null
    return parsed?.success ? parsed.data.map(t => ({ ...t, tools: [] })) : []
  } catch {
    return []
  }
}

/** Keeps the last turns that have text (an empty or stopped-before-any-token answer is not worth restoring). */
export function saveChatTurns(turns: readonly ChatTurn[]): void {
  try {
    const keep = turns
      .filter(t => t.text.trim())
      .slice(-CHAT_STORED_TURNS)
      .map(({ role, text, sources }) => ({ role, text, sources }))
    if (keep.length === 0) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(keep))
  } catch {
    // storage blocked or full: the conversation just is not kept
  }
}

export function clearChatTurns(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing stored, or storage blocked
  }
}

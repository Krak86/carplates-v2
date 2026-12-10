import { CHAT_MAX_MESSAGE_CHARS, maskIdentifiers } from '@carplates/shared'

/**
 * Text that goes into the chat input from outside the drawer (an "Ask the assistant" link, `?q=`): identifiers masked,
 * trimmed, capped to the message limit. It only fills the input; sending is always the visitor's click.
 */
export function sanitizeChatPrefill(text: string | null | undefined): string {
  return text ? maskIdentifiers(text).trim().slice(0, CHAT_MAX_MESSAGE_CHARS) : ''
}

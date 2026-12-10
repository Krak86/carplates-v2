import { useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

import { CHAT_WIDTH_DEFAULT, CHAT_WIDTH_KEY, CHAT_WIDTH_STEP, chatWidthMax, clampChatWidth } from './helpers'

function readWidth(): number {
  try {
    const stored = Number(localStorage.getItem(CHAT_WIDTH_KEY))
    return Number.isFinite(stored) && stored > 0 ? clampChatWidth(stored, window.innerWidth) : CHAT_WIDTH_DEFAULT
  } catch {
    return CHAT_WIDTH_DEFAULT
  }
}

function saveWidth(width: number): void {
  try {
    localStorage.setItem(CHAT_WIDTH_KEY, String(Math.round(width)))
  } catch {
    // storage blocked: the width only lasts for this open drawer
  }
}

/**
 * The drawer's width (desktop only): drag the handle on its left edge, or use the arrow keys on it. The sheet is
 * pinned to the right, so the width is the distance from the pointer to the right edge of the window.
 */
export function useChatResize() {
  const [width, setWidth] = useState(readWidth)

  const commit = (next: number): void => {
    const clamped = clampChatWidth(next, window.innerWidth)
    setWidth(clamped)
    saveWidth(clamped)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    setWidth(clampChatWidth(window.innerWidth - e.clientX, window.innerWidth))
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>): void => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.currentTarget.releasePointerCapture(e.pointerId)
    commit(window.innerWidth - e.clientX)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    // The sheet grows towards the left.
    if (e.key === 'ArrowLeft') commit(width + CHAT_WIDTH_STEP)
    else if (e.key === 'ArrowRight') commit(width - CHAT_WIDTH_STEP)
    else if (e.key === 'Home') commit(0)
    else if (e.key === 'End') commit(Number.MAX_SAFE_INTEGER)
    else return
    e.preventDefault()
  }

  return {
    width,
    max: chatWidthMax(typeof window === 'undefined' ? 1280 : window.innerWidth),
    reset: () => commit(CHAT_WIDTH_DEFAULT),
    handleProps: { onPointerDown, onPointerMove, onPointerUp, onKeyDown }
  }
}

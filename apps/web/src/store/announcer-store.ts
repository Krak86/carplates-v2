import { create } from 'zustand'

type AnnouncerState = {
  text: string
  /** Bumped on every call, so the same text twice in a row is still announced. */
  seq: number
  announce: (text: string) => void
}

/** The one polite live region's content (`LiveAnnouncer`); call `announce` from anywhere, also outside React. */
export const useAnnouncerStore = create<AnnouncerState>(set => ({
  text: '',
  seq: 0,
  announce: text => set(s => ({ text, seq: s.seq + 1 }))
}))

export const announce = (text: string): void => useAnnouncerStore.getState().announce(text)

import musicUrl from './audio/race-music.mp3'

/**
 * Background music: one looped chiptune track (Pixabay Content License, `audio/race-music.mp3`, mono 80 kbit/s) through Web Audio.
 * Its own AudioContext and its own switch, independent of the engine / siren / horn `Sound`. The loop is scheduled cycle by
 * cycle: each cycle fades in and out over `FADE_S`, and the next one starts as the previous fades out, so the seam is a
 * crossfade, not a gap. The file is fetched (and runtime-cached by the service worker) when the music is first switched on.
 */
export type Music = {
  setEnabled: (on: boolean) => void
  /** Holds the track where it is (the context is suspended) and carries on from there. */
  setPaused: (on: boolean) => void
  destroy: () => void
}

const LEVEL = 0.32
const FADE_S = 2.5
/** Switching off fades out quickly instead of cutting. */
const STOP_FADE_S = 0.4
const LOOKAHEAD_S = 4
const PUMP_MS = 1000

export function createMusic(): Music {
  let ac: AudioContext | null = null
  let out: GainNode
  let buffer: AudioBuffer | null = null
  let loading = false
  let enabled = false
  let paused = false
  let nextStart = 0
  let pumpTimer: ReturnType<typeof setInterval> | undefined
  let stopTimer: ReturnType<typeof setTimeout> | undefined
  const live = new Set<AudioBufferSourceNode>()

  function scheduleCycle(ctx: AudioContext, track: AudioBuffer, at: number): void {
    const src = ctx.createBufferSource()
    src.buffer = track
    const g = ctx.createGain()
    const end = at + track.duration
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(1, at + FADE_S)
    g.gain.setValueAtTime(1, end - FADE_S)
    g.gain.linearRampToValueAtTime(0, end)
    src.connect(g).connect(out)
    src.start(at)
    live.add(src)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
      live.delete(src)
    }
    nextStart = end - FADE_S
  }

  /** Keeps the next cycle queued a few seconds ahead. */
  function pump(): void {
    if (!enabled || !ac || !buffer) return
    while (nextStart < ac.currentTime + LOOKAHEAD_S)
      scheduleCycle(ac, buffer, Math.max(nextStart, ac.currentTime + 0.05))
  }

  async function load(ctx: AudioContext): Promise<void> {
    if (buffer || loading) return
    loading = true
    try {
      const res = await fetch(musicUrl)
      buffer = await ctx.decodeAudioData(await res.arrayBuffer())
    } catch {
      // offline and never cached, or a decoder without MP3: the game stays silent
    } finally {
      loading = false
    }
    if (enabled && ac === ctx) {
      nextStart = 0
      pump()
    }
  }

  /** The autoplay policy keeps a context suspended until a gesture; the first key or tap after switching on wakes it. */
  function wake(): void {
    if (enabled && !paused && ac?.state === 'suspended' && !document.hidden) void ac.resume()
  }

  /** A hidden tab is silent: the game itself pauses there. */
  function handleVisibility(): void {
    if (document.hidden) void ac?.suspend()
    else wake()
  }

  function stopSources(): void {
    for (const src of live) {
      try {
        src.stop()
      } catch {
        // already ended
      }
    }
  }

  return {
    setPaused(on) {
      paused = on
      if (!ac || !enabled) return
      if (on) void ac.suspend()
      else if (!document.hidden) void ac.resume()
    },
    setEnabled(on) {
      if (on === enabled) return
      enabled = on
      clearTimeout(stopTimer)
      if (on) {
        if (!ac) {
          ac = new AudioContext()
          out = ac.createGain()
          out.connect(ac.destination)
          document.addEventListener('visibilitychange', handleVisibility)
          window.addEventListener('pointerdown', wake)
          window.addEventListener('keydown', wake)
        }
        stopSources()
        out.gain.cancelScheduledValues(ac.currentTime)
        out.gain.setValueAtTime(LEVEL, ac.currentTime)
        nextStart = 0
        if (!paused) void ac.resume()
        pumpTimer = setInterval(pump, PUMP_MS)
        if (buffer) pump()
        else void load(ac)
      } else if (ac) {
        clearInterval(pumpTimer)
        const t = ac.currentTime
        out.gain.cancelScheduledValues(t)
        out.gain.setValueAtTime(out.gain.value, t)
        out.gain.linearRampToValueAtTime(0, t + STOP_FADE_S)
        const ctx = ac
        stopTimer = setTimeout(
          () => {
            stopSources()
            void ctx.suspend()
          },
          STOP_FADE_S * 1000 + 50
        )
      }
    },
    destroy() {
      enabled = false
      clearInterval(pumpTimer)
      clearTimeout(stopTimer)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
      void ac?.close()
      ac = null
    }
  }
}

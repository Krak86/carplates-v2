/**
 * Records one voice clip and returns it as the WAV the speech service takes (16 kHz mono 16-bit). Loaded lazily, on the
 * first use of a microphone button. The recording stops on request, after a pause that follows speech, or at the cap.
 */
import { checkUploadSize, SPEECH_MAX_SECONDS, UPLOAD_LIMITS } from '@carplates/shared'

const SAMPLE_RATE = 16_000
const WAV_HEADER_BYTES = 44
/** A pause this long after speech ends the recording. */
const SILENCE_MS = 2000
const LEVEL_EVERY_MS = 100
/** Speech is this many times louder than the quietest moment so far, with the threshold (RMS) kept inside the bounds. */
const SPEECH_OVER_FLOOR = 3
const MIN_SPEECH_RMS = 0.01
const MAX_SPEECH_RMS = 0.05

type Options = {
  /** Cancel: the microphone is released and the promise rejects with an `AbortError`. */
  signal: AbortSignal
  /** Finish now and keep what was recorded. */
  stop: AbortSignal
  onStart: () => void
}

const releaseMicrophone = (stream: MediaStream): void => stream.getTracks().forEach(track => track.stop())

function capture(context: AudioContext, stream: MediaStream, { signal, stop, onStart }: Options): Promise<Blob> {
  return new Promise((resolve, reject) => {
    // The browser's own format (WebM, or MP4 in Safari): `decodeAudioData` reads whatever the same browser wrote.
    const recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    source.connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    const startedAt = Date.now()
    let floor = Number.POSITIVE_INFINITY
    let lastSpeechAt: number | null = null

    const finish = (): void => {
      clearInterval(timer)
      signal.removeEventListener('abort', finish)
      stop.removeEventListener('abort', finish)
      if (recorder.state !== 'inactive') recorder.stop()
    }
    const listen = (): void => {
      analyser.getFloatTimeDomainData(samples)
      const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
      floor = Math.min(floor, rms)
      const threshold = Math.min(MAX_SPEECH_RMS, Math.max(MIN_SPEECH_RMS, floor * SPEECH_OVER_FLOOR))
      const now = Date.now()
      if (rms > threshold) lastSpeechAt = now
      const paused = lastSpeechAt !== null && now - lastSpeechAt >= SILENCE_MS
      if (paused || now - startedAt >= SPEECH_MAX_SECONDS * 1000) finish()
    }

    recorder.ondataavailable = (e): void => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = (): void => {
      finish()
      source.disconnect()
      resolve(new Blob(chunks, { type: recorder.mimeType }))
    }
    recorder.onerror = (): void => {
      finish()
      reject(new Error('Recording failed'))
    }
    recorder.start()
    signal.addEventListener('abort', finish, { once: true })
    stop.addEventListener('abort', finish, { once: true })
    const timer = setInterval(listen, LEVEL_EVERY_MS)
    onStart()
  })
}

function encodeWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(WAV_HEADER_BYTES + samples.length * 2))
  const text = (at: number, value: string): void => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, view.byteLength - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // fmt chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true) // bytes per second
  view.setUint16(32, 2, true) // bytes per frame
  view.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((v, i) => {
    const clamped = Math.max(-1, Math.min(1, v))
    view.setInt16(WAV_HEADER_BYTES + i * 2, Math.round(clamped * 0x7fff), true)
  })
  return new Blob([view.buffer], { type: 'audio/wav' })
}

/** Decodes the browser's format, then lets an offline context resample it and mix it down to one channel. */
async function toWav(context: AudioContext, recorded: Blob): Promise<Blob> {
  const decoded = await context.decodeAudioData(await recorded.arrayBuffer())
  // The service refuses longer clips, and the stop timer can overshoot the cap by a little.
  const length = Math.min(Math.ceil(decoded.duration * SAMPLE_RATE), SPEECH_MAX_SECONDS * SAMPLE_RATE)
  if (length < 1) return new Blob()
  const offline = new OfflineAudioContext(1, length, SAMPLE_RATE)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  return encodeWav((await offline.startRendering()).getChannelData(0))
}

/** `null` when the clip is too short to hold speech. Every way out releases the microphone. */
export async function recordClip(options: Options): Promise<Blob | null> {
  // Created before the permission prompt, while the click still counts as a user gesture (iOS keeps it suspended otherwise).
  const context = new AudioContext()
  let stream: MediaStream | undefined
  try {
    void context.resume().catch(() => {})
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    })
    options.signal.throwIfAborted()
    const recorded = await capture(context, stream, options)
    releaseMicrophone(stream)
    options.signal.throwIfAborted()
    if (recorded.size === 0) return null
    const wav = await toWav(context, recorded)
    options.signal.throwIfAborted()
    return checkUploadSize(wav.size, UPLOAD_LIMITS.speechAudio) === 'too-small' ? null : wav
  } finally {
    if (stream) releaseMicrophone(stream)
    void context.close().catch(() => {})
  }
}

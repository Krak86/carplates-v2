// Speech quality and speed check (docs/voice-plan.md, session 2). Needs `pnpm asr:build`, ffmpeg and Docker.
// Starts its own containers on 2 CPUs, with 1 and 2 threads, and writes services/asr/eval/results.md.
// Recordings: services/asr/eval/<phrase id>.<wav|m4a|mp3|ogg|webm> (see phrases.json and `pnpm asr:record`).
// With no recordings it still measures speed, memory and silence, on an English synthetic voice (Windows).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const IMAGE = 'carplates-v2-asr-asr'
const NAME = 'carsua-asr-bench'
const URL_BASE = 'http://127.0.0.1:8090'
const RATE = 16000

const evalDir = fileURLToPath(new URL('../eval/', import.meta.url))
const phrases = JSON.parse(readFileSync(new URL('phrases.json', import.meta.url), 'utf8'))
mkdirSync(evalDir, { recursive: true })

const run = (cmd, args, opts) => execFileSync(cmd, args, { maxBuffer: 1 << 26, ...opts })

/** Any audio file -> raw 16 kHz mono 16-bit samples. */
const decode = file =>
  run('ffmpeg', ['-loglevel', 'error', '-i', file, '-ar', String(RATE), '-ac', '1', '-f', 's16le', '-'])

const wav = pcm => {
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + pcm.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(RATE, 24)
  head.writeUInt32LE(RATE * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([head, pcm])
}

const recordings = phrases.flatMap(phrase => {
  const ext = ['wav', 'm4a', 'mp3', 'ogg', 'webm'].find(e => existsSync(`${evalDir}${phrase.id}.${e}`))
  return ext ? [{ ...phrase, pcm: decode(`${evalDir}${phrase.id}.${ext}`) }] : []
})

const synthetic = () => {
  const file = `${evalDir}synthetic.wav`
  const text = phrases
    .filter(p => p.lang === 'en')
    .map(p => p.text)
    .join(' ')
  const script = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile($env:OUT); $s.Speak($env:TEXT); $s.Dispose()`
  run('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, OUT: file, TEXT: text } })
  return decode(file)
}

/** A clip of exactly `seconds`, made by repeating the speech. */
const clip = (speech, seconds) => {
  const out = Buffer.alloc(seconds * RATE * 2)
  for (let at = 0; at < out.length; at += speech.length) speech.copy(out, at)
  return out
}

/** White noise at `peak` of full scale, from a fixed seed; `smooth` turns it into low hum. */
const noise = (seconds, peak, smooth = 0) => {
  const out = Buffer.alloc(seconds * RATE * 2)
  let seed = 1
  let last = 0
  for (let at = 0; at < out.length; at += 2) {
    seed = (seed * 48271) % 2147483647
    last = smooth * last + (1 - smooth) * ((seed / 2147483647) * 2 - 1)
    out.writeInt16LE(Math.round(last * peak * 32767), at)
  }
  return out
}

const speech = recordings.length ? Buffer.concat(recordings.map(r => r.pcm)) : synthetic()

const transcribe = async (pcm, lang) => {
  const started = performance.now()
  const res = await fetch(`${URL_BASE}/transcribe?lang=${lang}`, { method: 'POST', body: wav(pcm) })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  const { text } = await res.json()
  return { text, ms: performance.now() - started }
}

const remove = () => {
  try {
    run('docker', ['rm', '-f', NAME], { stdio: 'ignore' })
  } catch {
    // not running
  }
}

/** Peak memory of the container since it started, in MiB (cgroup v2). */
const peakMib = () => Math.round(Number(run('docker', ['exec', NAME, 'cat', '/sys/fs/cgroup/memory.peak'])) / 2 ** 20)

const start = async threads => {
  remove()
  run('docker', [
    'run',
    '-d',
    '--name',
    NAME,
    '--cpus',
    '2',
    '-e',
    `ASR_THREADS=${threads}`,
    '-p',
    '127.0.0.1:8090:8089',
    IMAGE
  ])
  for (let i = 0; i < 100; i++) {
    await sleep(200)
    try {
      // nosemgrep: typescript.react.security.react-insecure-request - loopback-only local container, no TLS to use
      if ((await fetch(`${URL_BASE}/healthz`)).ok) return
    } catch {
      // still loading
    }
  }
  throw new Error('the service did not start')
}

const words = text =>
  text
    .toLowerCase()
    .replaceAll(/[’ʼ]/g, "'")
    .match(/[\p{L}\p{N}']+/gu) ?? []

/** Word-level edit distance. Digits against spelled-out numbers count as errors: read the text too. */
const errors = (want, got) => {
  let row = got.map((_, i) => i + 1)
  for (const [i, word] of want.entries()) {
    let diagonal = i
    let left = i + 1
    row = row.map((up, j) => {
      left = Math.min(up + 1, left + 1, diagonal + (word === got[j] ? 0 : 1))
      diagonal = up
      return left
    })
  }
  return row.at(-1) ?? want.length
}

const lines = [
  `Speech source: ${recordings.length ? `${recordings.length} recordings` : 'synthetic English voice'}`,
  ''
]
const table = (...header) => lines.push(`| ${header.join(' | ')} |`, `|${' --- |'.repeat(header.length)}`)
const row = (...cells) => lines.push(`| ${cells.join(' | ')} |`)

try {
  for (const threads of [1, 2]) {
    await start(threads)
    lines.push(`### 2 CPUs, ${threads} thread(s)`, '', `Peak memory after start: ${peakMib()} MiB`, '')
    table('Clip', 'Time, median of 3', 'Peak memory')
    for (const seconds of [5, 10, 15, 30]) {
      const times = []
      for (let i = 0; i < 3; i++) times.push((await transcribe(clip(speech, seconds), 'en')).ms)
      row(`${seconds} s`, `${(times.sort((a, b) => a - b)[1] / 1000).toFixed(2)} s`, `${peakMib()} MiB`)
    }
    const started = performance.now()
    await Promise.all([1, 2].map(() => transcribe(clip(speech, 10), 'en')))
    lines.push(
      '',
      `Two 10 s clips at once: ${((performance.now() - started) / 1000).toFixed(2)} s. Peak memory: ${peakMib()} MiB`,
      ''
    )
  }

  lines.push('### Silence and noise (expected: empty)', '')
  table('Sound', 'uk', 'ru', 'en')
  const quiet = [
    ['digital silence, 10 s', Buffer.alloc(10 * RATE * 2)],
    ['faint white noise, 10 s', noise(10, 0.01)],
    ['loud white noise, 10 s', noise(10, 0.2)],
    ['low hum, 10 s', noise(10, 0.5, 0.98)],
    ['digital silence, 30 s', Buffer.alloc(30 * RATE * 2)]
  ]
  for (const [label, pcm] of quiet) {
    const got = []
    for (const lang of ['uk', 'ru', 'en']) got.push((await transcribe(pcm, lang)).text || '(empty)')
    row(label, ...got)
  }

  if (recordings.length) {
    lines.push('', '### Recordings', '')
    table('Id', 'Said', 'Recognised', 'Wrong words', 'Time')
    let wrong = 0
    let total = 0
    for (const r of recordings) {
      const { text, ms } = await transcribe(r.pcm, r.lang)
      const want = words(r.text)
      const missed = errors(want, words(text))
      wrong += missed
      total += want.length
      row(r.id, r.text, text, `${missed}/${want.length}`, `${(ms / 1000).toFixed(2)} s`)
    }
    lines.push(
      '',
      `Word error rate: ${((100 * wrong) / total).toFixed(1)} % (digits for spoken numbers count as errors).`
    )
  }
} finally {
  remove()
}

const report = `${lines.join('\n')}\n`
writeFileSync(`${evalDir}results.md`, report)
console.log(report)

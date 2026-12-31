// Black-box test of the speech service (`pnpm asr:test`). Needs `pnpm asr:build` and Docker; starts its own
// container. The clips in services/asr/test/ are synthetic voices, one per language: uk and ru from Piper
// (uk_UA-ukrainian_tts-medium, ru_RU-irina-medium), en from espeak-ng. The model hears nothing in espeak uk / ru.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

const IMAGE = 'carplates-v2-asr-asr'
const NAME = 'carsua-asr-test'
const URL_BASE = 'http://127.0.0.1:8091'
const RATE = 16000

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const clip = lang => readFileSync(new URL(`../test/${lang}.wav`, import.meta.url))

/** A silent WAV of `seconds`, with the header fields that `change` overrides. */
const silence = (seconds, change = {}) => {
  const { rate = RATE, channels = 1, riffExtra = 0 } = change
  const size = Math.round(seconds * rate) * channels * 2
  const out = Buffer.alloc(44 + size)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + size + riffExtra, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(channels, 22)
  out.writeUInt32LE(rate, 24)
  out.writeUInt32LE(rate * channels * 2, 28)
  out.writeUInt16LE(channels * 2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(size, 40)
  return out
}

const post = async (body, lang = 'uk') => {
  const res = await fetch(`${URL_BASE}/transcribe?lang=${lang}`, { method: 'POST', body })
  return { status: res.status, body: await res.json() }
}

describe('speech service', () => {
  before(async () => {
    try {
      docker('rm', '-f', NAME)
    } catch {
      // no leftover container
    }
    docker('run', '-d', '--name', NAME, '--cpus', '2', '-p', '127.0.0.1:8091:8089', IMAGE)
    for (let i = 0; i < 100; i++) {
      try {
        // nosemgrep: typescript.react.security.react-insecure-request - loopback-only local container, no TLS to use
        if ((await fetch(`${URL_BASE}/healthz`)).ok) return
      } catch {
        await sleep(100)
      }
    }
    throw new Error('the service did not start')
  })
  after(() => docker('rm', '-f', NAME))

  it('runs as user 10001 and passes its own healthcheck', () => {
    assert.equal(docker('inspect', '-f', '{{.Config.User}}', NAME).trim(), '10001:10001')
    docker('exec', NAME, 'carsua-asr', 'healthcheck')
  })

  for (const [lang, word] of [
    ['uk', /машин/i],
    ['ru', /машин/i],
    ['en', /car/i]
  ])
    it(`recognises speech: ${lang}`, async () => {
      const res = await post(clip(lang), lang)
      assert.equal(res.status, 200)
      assert.match(res.body.text, word)
    })

  it('answers silence with empty text, up to the 30 s cap', async () => {
    for (const lang of ['uk', 'ru', 'en'])
      assert.deepEqual(await post(silence(30), lang), { status: 200, body: { text: '' } })
  })

  it('rejects a bad language, format or header', async () => {
    assert.equal((await post(silence(1), 'de')).status, 400)
    for (const body of [
      Buffer.from('OggS'),
      silence(1, { rate: 48000 }),
      silence(1, { channels: 2 }),
      silence(1, { riffExtra: 2 }),
      silence(1).subarray(0, 1000)
    ]) {
      const res = await post(body)
      assert.equal(res.status, 400)
      assert.equal(typeof res.body.error, 'string')
    }
  })

  it('answers 413 above 30 s and above the body cap', async () => {
    assert.deepEqual(await post(silence(30.1)), { status: 413, body: { error: 'audio longer than 30 s' } })
    assert.deepEqual(await post(Buffer.alloc(1_100_000)), { status: 413, body: { error: 'audio too large' } })
  })

  it('answers 503 busy when both slots stay taken', async () => {
    // Half a CPU makes one 30 s clip take far longer than the wait for a slot.
    docker('update', '--cpus', '0.5', NAME)
    const speech = clip('en').subarray(44)
    const long = silence(30)
    for (let at = 44; at < long.length; at += speech.length) speech.copy(long, at)
    const answers = await Promise.all(Array.from({ length: 4 }, () => post(long, 'en')))
    docker('update', '--cpus', '2', NAME)
    assert.deepEqual(answers.map(a => a.status).sort(), [200, 200, 503, 503])
    assert.deepEqual(answers.find(a => a.status === 503).body, { error: 'busy' })
  })

  it('logs no text and no audio', () => {
    assert.equal(docker('logs', NAME).trim(), 'asr listening on :8089')
  })
})

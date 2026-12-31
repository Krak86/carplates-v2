// Records the check phrases (phrases.json) from a microphone into services/asr/eval/, which is gitignored.
// Usage: pnpm asr:record            (all phrases that have no recording yet)
//        pnpm asr:record uk-03      (record these again)
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const evalDir = fileURLToPath(new URL('../eval/', import.meta.url))
const phrases = JSON.parse(readFileSync(new URL('phrases.json', import.meta.url), 'utf8'))

const listing = spawnSync('ffmpeg', ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], {
  encoding: 'utf8'
}).stderr
const mics = [...(listing ?? '').matchAll(/"([^"]+)" \(audio\)/g)].map(m => m[1])
if (!mics.length) throw new Error('No microphone found (needs ffmpeg with dshow, Windows)')

const rl = createInterface({ input: process.stdin, output: process.stdout })
mics.forEach((mic, i) => console.log(`${i + 1}. ${mic}`))
const mic = mics[Number(await rl.question('Microphone number [1]: ')) - 1] ?? mics[0]

mkdirSync(evalDir, { recursive: true })
const only = process.argv.slice(2).filter(arg => arg !== '--')
const todo = phrases.filter(p => (only.length ? only.includes(p.id) : !existsSync(`${evalDir}${p.id}.wav`)))

for (const [i, phrase] of todo.entries()) {
  console.log(`\n[${i + 1}/${todo.length}] ${phrase.id}\n\n    ${phrase.text}\n`)
  await rl.question('Press Enter, wait half a second, read it aloud...')
  const ffmpeg = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'dshow',
      '-i',
      `audio=${mic}`,
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      `${evalDir}${phrase.id}.wav`
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  )
  const done = new Promise(resolve => ffmpeg.on('close', resolve))
  await rl.question('Recording. Press Enter when you have finished.')
  ffmpeg.stdin.end('q')
  if ((await done) !== 0) throw new Error('ffmpeg failed')
}
rl.close()
console.log(`\nDone. Now run: pnpm asr:bench`)

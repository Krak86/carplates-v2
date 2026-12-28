import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CHAT_MODES } from '@carplates/shared'

// How `AI_CHAT_MODE` reaches the VPS (docs/local-llm-plan.md): the files have to agree, and deploy-api.sh has to act on it.

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8')

const deploy = read('infra/vps/deploy-api.sh')
const compose = read('infra/docker-compose.prod.yml')
const bench = read('infra/vps/llm-bench.sh')

const assigned = (script: string, name: string): string =>
  new RegExp(`^\\s*${name}='?([^'\\s]+)'?`, 'm').exec(script)?.[1] ?? `no ${name}`

/** The lines of one top-level compose service. */
const service = (name: string): string => new RegExp(`^  ${name}:\\n(?:(?: {4}.*)?\\n)+`, 'm').exec(compose)?.[0] ?? ''

describe('chat mode config on the VPS', () => {
  it.each(['AI_CHAT_MODE', 'AI_CHAT_LOCAL_TIMEOUT_MS'])('hands %s from GitHub variables to api.env', name => {
    expect(read('.github/workflows/deploy-api.yml')).toContain(`${name}: \${{ vars.${name} }}`)
    const emitted = /emit AUTH_SECRET[\s\S]*?\} > api\.env/.exec(read('infra/ci/sync-env.sh'))?.[0]
    expect(emitted?.split(/\s+/)).toContain(name)
  })

  it('points the api at the llm service over a network with no route out', () => {
    expect(compose).toContain('LOCAL_LLM_URL: http://llm:8080')
    expect(service('llm')).toContain('networks: [llm_net]')
    expect(compose).toMatch(/^ {2}llm_net:.*\n {4}internal: true$/m)
  })

  it('never starts the model with a plain `up`', () => {
    expect(service('llm')).toContain('profiles: [llm]')
  })

  it('loads the file that the deploy downloads', () => {
    expect(service('llm')).toContain(`/models/${assigned(deploy, 'LLM_FILE')}\n`)
  })

  it('runs the image and model of the speed check', () => {
    expect(service('llm')).toContain(`image: ${assigned(bench, 'IMAGE')} `)
    for (const [ours, theirs] of [
      ['LLM_REPO', 'REPO'],
      ['LLM_REV', 'REV'],
      ['LLM_FILE', 'FILE'],
      ['LLM_SHA', 'SHA']
    ] as const)
      expect(bench).toContain(`${theirs}=${assigned(deploy, ours)}`)
  })
})

const MODEL = 'model-bytes'
const MODEL_SHA = createHash('sha256').update(MODEL).digest('hex')

/** The local model part of deploy-api.sh, with the checksum of a tiny stand-in file. */
const block = (/# Local chat model[\s\S]*?(?=\nprune_images)/.exec(deploy)?.[0] ?? 'exit 99').replace(
  /^LLM_SHA=.*$/m,
  `LLM_SHA=${MODEL_SHA}`
)
const FILE = assigned(deploy, 'LLM_FILE')

/** What lib.sh, docker and curl would do; the `FAIL_*` variables break one step. */
const STUBS = `
set -euo pipefail
docker() { echo "docker $*" >> ../calls; [[ "$*" != *"\${FAIL_DOCKER:-nothing}"* ]]; }
pull_image() { echo "pull $1" >> ../calls; [ -z "\${FAIL_PULL:-}" ]; }
wait_healthy() { echo "wait $*" >> ../calls; HEALTH_STATUS=starting; [ -z "\${FAIL_HEALTH:-}" ]; }
curl() {
  echo curl >> ../calls
  while [ "$1" != -o ]; do shift; done
  printf '%s' "\${DOWNLOAD-${MODEL}}" > "$2"
  [ -z "\${FAIL_CURL:-}" ]
}
`

describe('deploy-api.sh local model step', () => {
  let root: string
  const model = (suffix = ''): string => join(root, 'models', `${FILE}${suffix}`)

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'deploy-llm-'))
    for (const dir of ['compose', 'env', 'models']) mkdirSync(join(root, dir))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  function run(apiEnv: string, vars: Record<string, string> = {}) {
    writeFileSync(join(root, 'env', 'api.env'), apiEnv)
    writeFileSync(join(root, 'calls'), '')
    // The variables are set inside the script: a Windows `bash` may not inherit them.
    const set = Object.entries(vars).map(([name, value]) => `${name}='${value}'\n`)
    const result = spawnSync('bash', ['-s'], {
      cwd: join(root, 'compose'),
      input: `${set.join('')}${STUBS}\n${block}\necho deploy-goes-on\n`,
      encoding: 'utf8'
    })
    expect(result.stdout, result.stderr).toContain('deploy-goes-on')
    expect(result.status).toBe(0)
    const calls = readFileSync(join(root, 'calls'), 'utf8').trim().split('\n')
    return { out: result.stdout, err: result.stderr, calls }
  }

  const started = 'docker compose up -d --no-deps llm'
  const stopped = 'docker compose stop llm'

  it.each(CHAT_MODES.filter(m => m !== 'gemini'))('downloads and starts the model in %s', mode => {
    const { out, calls } = run(`GIT_SHA=abc\nAI_CHAT_MODE=${mode}\n`)
    expect(calls).toEqual(['curl', 'pull llm', started, 'wait llm 120'])
    expect(out).toContain(`llm: healthy (AI_CHAT_MODE=${mode})`)
    expect(readFileSync(model(), 'utf8')).toBe(MODEL)
  })

  it.each([
    ['is gemini', 'AI_CHAT_MODE=gemini\n'],
    ['is unset', 'GIT_SHA=abc\n'],
    ['is a typo', 'AI_CHAT_MODE=locla\n']
  ])('stops the model when the mode %s', (_name, apiEnv) => {
    expect(run(apiEnv).calls).toEqual([stopped])
  })

  it('ignores spaces around the mode, like the api', () => {
    expect(run('AI_CHAT_MODE= local_first \r\n').calls).toContain(started)
  })

  it('does not download a model that is already there', () => {
    writeFileSync(model(), MODEL)
    expect(run('AI_CHAT_MODE=local\n').calls).toEqual(['pull llm', started, 'wait llm 120'])
  })

  it('downloads again over a file with a wrong checksum', () => {
    writeFileSync(model(), 'broken')
    expect(run('AI_CHAT_MODE=local\n').calls).toContain('curl')
    expect(readFileSync(model(), 'utf8')).toBe(MODEL)
  })

  it('keeps a partial download for the next deploy and does not start', () => {
    const { err, calls } = run('AI_CHAT_MODE=local\n', { FAIL_CURL: '1', DOWNLOAD: 'mod' })
    expect(calls).not.toContain(started)
    expect(err).toContain('llm: warn: not running')
    expect(readFileSync(model('.part'), 'utf8')).toBe('mod')
    expect(existsSync(model())).toBe(false)
  })

  it('drops a finished download with a wrong checksum', () => {
    const { calls } = run('AI_CHAT_MODE=local\n', { DOWNLOAD: 'other' })
    expect(calls).not.toContain(started)
    expect(existsSync(model('.part'))).toBe(false)
    expect(existsSync(model())).toBe(false)
  })

  it('only warns when the image cannot be pulled', () => {
    const { err, calls } = run('AI_CHAT_MODE=local\n', { FAIL_PULL: '1' })
    expect(calls).not.toContain(started)
    expect(err).toContain('llm: warn: not running')
  })

  it('only warns, with the logs, when the model does not get healthy', () => {
    const { err, calls } = run('AI_CHAT_MODE=local\n', { FAIL_HEALTH: '1' })
    expect(err).toContain('status=starting')
    expect(calls).toContain('docker compose logs --tail 40 llm')
  })

  it('only warns when the model cannot be stopped', () => {
    expect(run('AI_CHAT_MODE=gemini\n', { FAIL_DOCKER: 'stop llm' }).err).toContain('could not stop')
  })
})

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiEnvLines, ensureEnvFiles, landingEnvLines } from './env-files.js'
import { Run } from './run-step.js'
import type { ServiceId } from './services.js'

const ALL_UP: ReadonlySet<ServiceId> = new Set<ServiceId>([
  'postgres',
  'redis',
  'mailpit',
  'loki',
  'vector',
  'cms',
  'alpr',
  'asr'
])
const CORE_ONLY: ReadonlySet<ServiceId> = new Set<ServiceId>(['postgres', 'redis', 'mailpit'])

describe('env lines', () => {
  it('points the api only at services that are up', () => {
    const all = apiEnvLines(ALL_UP).join('\n')
    expect(all).toContain('REDIS_URL=redis://localhost:6379')
    expect(all).toContain('ALPR_LOCAL_URL=http://localhost:8088')
    expect(all).toContain('LOKI_URL=http://localhost:3100')
    expect(all).toContain('ASR_LOCAL_URL=http://localhost:8089')
    const core = apiEnvLines(CORE_ONLY).join('\n')
    expect(core).not.toContain('ALPR_LOCAL_URL')
    expect(core).not.toContain('ASR_LOCAL_URL')
    expect(core).not.toContain('LOKI_URL')
    expect(core).toContain('MAIL_TRANSPORT=smtp')
  })

  it('points the landing at the local CMS only when it is up', () => {
    expect(landingEnvLines(ALL_UP)).toContain('CMS_URL=http://localhost:1337')
    expect(landingEnvLines(CORE_ONLY).join('\n')).not.toContain('CMS_URL')
    expect(landingEnvLines(CORE_ONLY)).toContain('CARSUA_API_URL=http://localhost:3000')
  })
})

describe('ensureEnvFiles', () => {
  let root: string
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'setup-env-'))
    for (const app of ['api', 'web', 'landing']) mkdirSync(join(root, 'apps', app), { recursive: true })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  it('creates a missing file from its example and appends the local block', () => {
    writeFileSync(join(root, 'apps/api/.env.example'), 'GOOGLE_CLIENT_ID=\n')
    ensureEnvFiles(new Run(), ALL_UP, root)
    const api = readFileSync(join(root, 'apps/api/.env'), 'utf8')
    expect(api.startsWith('GOOGLE_CLIENT_ID=\n')).toBe(true)
    expect(api).toContain('local services')
    expect(api).toContain('REDIS_URL=redis://localhost:6379')
    expect(readFileSync(join(root, 'apps/landing/.env.local'), 'utf8')).toContain('CMS_URL=http://localhost:1337')
    expect(existsSync(join(root, 'apps/web/.env'))).toBe(true)
  })

  it('works without an example file', () => {
    ensureEnvFiles(new Run(), CORE_ONLY, root)
    expect(readFileSync(join(root, 'apps/api/.env'), 'utf8')).toContain('PUBLIC_SITE_URL=http://localhost:5173')
  })

  it('never touches a file that already exists', () => {
    writeFileSync(join(root, 'apps/api/.env'), 'MINE=1\n')
    ensureEnvFiles(new Run(), ALL_UP, root)
    expect(readFileSync(join(root, 'apps/api/.env'), 'utf8')).toBe('MINE=1\n')
  })
})
